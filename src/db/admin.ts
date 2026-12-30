import { and, asc, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  assistancePrograms,
  auditLogs,
  communityReports,
  emergencyAlerts,
  incidentCategories,
  priceSubmissions,
  roleUser,
  roles,
  users,
} from './schema.ts';
import { sql } from 'drizzle-orm';

export async function getEnrichedAdminOverview() {
  const [userCount, roleList, pendingPrices, pendingReports, activeAlertsCount, publishedProgramsCount] =
    await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db.select().from(roles).orderBy(asc(roles.id)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(priceSubmissions)
        .where(eq(priceSubmissions.status, 'pending')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityReports)
        .where(eq(communityReports.status, 'pending')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(emergencyAlerts)
        .where(eq(emergencyAlerts.isActive, true)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(assistancePrograms)
        .where(eq(assistancePrograms.publicationStatus, 'published')),
    ]);

  return {
    usersCount: userCount[0]?.count ?? 0,
    roles: roleList,
    pendingPriceSubmissions: pendingPrices[0]?.count ?? 0,
    pendingCommunityReports: pendingReports[0]?.count ?? 0,
    activeAlertsCount: activeAlertsCount[0]?.count ?? 0,
    publishedProgramsCount: publishedProgramsCount[0]?.count ?? 0,
  };
}

export async function listUsersWithRolesAdmin(search?: string) {
  const trimmed = search?.trim();
  const whereClause = trimmed
    ? or(ilike(users.email, `%${trimmed}%`), ilike(users.displayName, `%${trimmed}%`))
    : undefined;

  const userRows = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      isActive: users.isActive,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(whereClause)
    .orderBy(desc(users.createdAt))
    .limit(100);

  if (userRows.length === 0) return [];

  const userIds = userRows.map((u) => u.id);
  const roleAssignments = await db
    .select({
      userId: roleUser.userId,
      roleId: roles.id,
      slug: roles.slug,
      name: roles.name,
    })
    .from(roleUser)
    .innerJoin(roles, eq(roleUser.roleId, roles.id))
    .where(inArray(roleUser.userId, userIds))
    .orderBy(asc(roles.id));

  const rolesByUser = new Map<number, Array<{ id: number; slug: string; name: string }>>();
  for (const row of roleAssignments) {
    const existing = rolesByUser.get(row.userId) ?? [];
    existing.push({ id: row.roleId, slug: row.slug, name: row.name });
    rolesByUser.set(row.userId, existing);
  }

  return userRows.map((u) => ({
    ...u,
    roles: rolesByUser.get(u.id) ?? [],
  }));
}

export async function updateUserRolesAdmin(
  adminUserId: number,
  targetUserId: number,
  roleSlugs: string[],
) {
  const uniqueSlugs = Array.from(new Set(roleSlugs.map((s) => s.trim()).filter(Boolean)));
  if (uniqueSlugs.length === 0) {
    return { error: 'empty_roles' as const };
  }

  // Prevent administrator self-lockout
  if (adminUserId === targetUserId && !uniqueSlugs.includes('administrator')) {
    return { error: 'self_demote' as const };
  }

  return await db.transaction(async (tx) => {
    const [targetUser] = await tx
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!targetUser) return { error: 'user_not_found' as const };

    const validRoles = await tx
      .select({ id: roles.id, slug: roles.slug, name: roles.name })
      .from(roles)
      .where(inArray(roles.slug, uniqueSlugs));

    if (validRoles.length !== uniqueSlugs.length) {
      return { error: 'invalid_role' as const };
    }

    await tx.delete(roleUser).where(eq(roleUser.userId, targetUserId));
    await tx.insert(roleUser).values(
      validRoles.map((r) => ({
        userId: targetUserId,
        roleId: r.id,
      })),
    );

    await tx.insert(auditLogs).values({
      actorUserId: adminUserId,
      action: 'user_roles.updated',
      entityType: 'users',
      entityId: String(targetUserId),
      metadata: JSON.stringify({ roles: validRoles.map((r) => r.slug) }),
    });

    return { roles: validRoles };
  });
}

export async function setUserActiveStatusAdmin(
  adminUserId: number,
  targetUserId: number,
  isActive: boolean,
) {
  if (adminUserId === targetUserId && !isActive) {
    return { error: 'self_deactivate' as const };
  }

  const [updated] = await db
    .update(users)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(users.id, targetUserId))
    .returning({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      isActive: users.isActive,
    });

  if (!updated) return { error: 'user_not_found' as const };

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: isActive ? 'user.activated' : 'user.deactivated',
    entityType: 'users',
    entityId: String(targetUserId),
    metadata: JSON.stringify({ isActive }),
  });

  return { user: updated };
}

export async function listAuditLogsAdmin(opts?: { limit?: number; search?: string }) {
  const safeLimit = Math.min(Math.max(opts?.limit ?? 60, 1), 200);
  const trimmed = opts?.search?.trim();
  const whereClause = trimmed
    ? or(
        ilike(auditLogs.action, `%${trimmed}%`),
        ilike(auditLogs.entityType, `%${trimmed}%`),
        ilike(users.displayName, `%${trimmed}%`),
        ilike(users.email, `%${trimmed}%`),
      )
    : undefined;

  return await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
      actorName: users.displayName,
      actorEmail: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorUserId, users.id))
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt))
    .limit(safeLimit);
}

export async function listAllAlertsAdmin() {
  return await db
    .select({
      id: emergencyAlerts.id,
      categoryId: emergencyAlerts.categoryId,
      categoryName: incidentCategories.name,
      title: emergencyAlerts.title,
      summary: emergencyAlerts.summary,
      affectedArea: emergencyAlerts.affectedArea,
      severity: emergencyAlerts.severity,
      officialSource: emergencyAlerts.officialSource,
      sourceUrl: emergencyAlerts.sourceUrl,
      publishedAt: emergencyAlerts.publishedAt,
      isActive: emergencyAlerts.isActive,
    })
    .from(emergencyAlerts)
    .innerJoin(incidentCategories, eq(emergencyAlerts.categoryId, incidentCategories.id))
    .orderBy(desc(emergencyAlerts.publishedAt))
    .limit(100);
}

export async function setEmergencyAlertActiveAdmin(
  adminUserId: number,
  alertId: number,
  isActive: boolean,
) {
  const [updated] = await db
    .update(emergencyAlerts)
    .set({ isActive })
    .where(and(eq(emergencyAlerts.id, alertId)))
    .returning();

  if (!updated) return null;

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: isActive ? 'emergency_alert.reactivated' : 'emergency_alert.archived',
    entityType: 'emergency_alerts',
    entityId: String(alertId),
    metadata: JSON.stringify({ isActive }),
  });

  return updated;
}
