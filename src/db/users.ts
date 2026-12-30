import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  notifications,
  permissionRole,
  permissions,
  roles,
  roleUser,
  userProfiles,
  users,
} from './schema.ts';

export interface HydratedRole {
  id: number;
  slug: string;
  name: string;
}

export interface HydratedUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  profile: {
    phone: string | null;
    region: string | null;
    province: string | null;
    cityMunicipality: string | null;
    barangay: string | null;
    preferredCommuteDays: number;
    notificationsEnabled: boolean;
  } | null;
  roles: HydratedRole[];
  permissions: string[];
}

export async function getOrCreateAuthenticatedUser(input: {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
}): Promise<HydratedUser> {
  try {
    const [upserted] = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: input.email,
        displayName: input.displayName,
        photoUrl: input.photoUrl,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: input.email,
          displayName: input.displayName,
          photoUrl: input.photoUrl,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    // Ensure profile row exists
    await db
      .insert(userProfiles)
      .values({ userId: upserted.id })
      .onConflictDoNothing({ target: userProfiles.userId });

    // Ensure default citizen role exists when user has zero roles assigned
    const existingRoles = await db
      .select({ id: roles.id, slug: roles.slug, name: roles.name })
      .from(roleUser)
      .innerJoin(roles, eq(roleUser.roleId, roles.id))
      .where(eq(roleUser.userId, upserted.id));

    let assignedRoles: HydratedRole[] = existingRoles;
    if (assignedRoles.length === 0) {
      const [citizenRole] = await db
        .select({ id: roles.id, slug: roles.slug, name: roles.name })
        .from(roles)
        .where(eq(roles.slug, 'citizen'));
      if (citizenRole) {
        await db
          .insert(roleUser)
          .values({ userId: upserted.id, roleId: citizenRole.id })
          .onConflictDoNothing();
        assignedRoles = [citizenRole];
        await db.insert(auditLogs).values({
          actorUserId: upserted.id,
          action: 'user.role.auto_assigned',
          entityType: 'users',
          entityId: String(upserted.id),
          metadata: JSON.stringify({ role: 'citizen' }),
        });
        await db.insert(notifications).values({
          userId: upserted.id,
          title: 'Welcome to KALINGA',
          body: 'Your citizen account is active. Complete your location preferences to personalize commute defaults and future local advisories.',
          category: 'account',
          isRead: false,
        });
      }
    }

    const roleIds = assignedRoles.map((r) => r.id);
    const permissionSet = new Set<string>();
    for (const roleId of roleIds) {
      const rolePerms = await db
        .select({ slug: permissions.slug })
        .from(permissionRole)
        .innerJoin(permissions, eq(permissionRole.permissionId, permissions.id))
        .where(eq(permissionRole.roleId, roleId));
      for (const perm of rolePerms) {
        permissionSet.add(perm.slug);
      }
    }

    const [profileRow] = await db
      .select({
        phone: userProfiles.phone,
        region: userProfiles.region,
        province: userProfiles.province,
        cityMunicipality: userProfiles.cityMunicipality,
        barangay: userProfiles.barangay,
        preferredCommuteDays: userProfiles.preferredCommuteDays,
        notificationsEnabled: userProfiles.notificationsEnabled,
      })
      .from(userProfiles)
      .where(eq(userProfiles.userId, upserted.id));

    return {
      id: upserted.id,
      uid: upserted.uid,
      email: upserted.email,
      displayName: upserted.displayName,
      photoUrl: upserted.photoUrl,
      isActive: upserted.isActive,
      lastLoginAt: upserted.lastLoginAt,
      createdAt: upserted.createdAt,
      profile: profileRow ?? null,
      roles: assignedRoles,
      permissions: Array.from(permissionSet),
    };
  } catch (error) {
    console.error('Database user synchronization failed:', error);
    throw new Error('Unable to synchronize user account right now.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  data: {
    displayName?: string;
    phone?: string | null;
    region?: string | null;
    province?: string | null;
    cityMunicipality?: string | null;
    barangay?: string | null;
    preferredCommuteDays?: number;
    notificationsEnabled?: boolean;
  },
) {
  try {
    if (data.displayName && data.displayName.trim().length >= 2) {
      await db
        .update(users)
        .set({ displayName: data.displayName.trim(), updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const [updated] = await db
      .insert(userProfiles)
      .values({
        userId,
        phone: data.phone ?? null,
        region: data.region ?? null,
        province: data.province ?? null,
        cityMunicipality: data.cityMunicipality ?? null,
        barangay: data.barangay ?? null,
        preferredCommuteDays: data.preferredCommuteDays ?? 22,
        notificationsEnabled: data.notificationsEnabled ?? true,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: {
          phone: data.phone ?? null,
          region: data.region ?? null,
          province: data.province ?? null,
          cityMunicipality: data.cityMunicipality ?? null,
          barangay: data.barangay ?? null,
          preferredCommuteDays: data.preferredCommuteDays ?? 22,
          notificationsEnabled: data.notificationsEnabled ?? true,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: userId,
      action: 'user.profile.updated',
      entityType: 'user_profiles',
      entityId: String(userId),
      metadata: JSON.stringify({
        hasCity: Boolean(data.cityMunicipality),
        preferredCommuteDays: data.preferredCommuteDays ?? 22,
        notificationsEnabled: data.notificationsEnabled ?? true,
      }),
    });

    return updated;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Unable to save profile changes right now.', { cause: error });
  }
}
