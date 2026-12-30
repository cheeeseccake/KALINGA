import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  assistancePrograms,
  auditLogs,
  budgetCategories,
  commodityCategories,
  commodityPrices,
  communityReports,
  emergencyAlerts,
  emergencyContacts,
  governmentAgencies,
  incidentCategories,
  notifications,
  priceSubmissions,
  roles,
  savedAssistancePrograms,
  transportModes,
  userProfiles,
  userSavedRoutes,
  users,
} from './schema.ts';

export async function getPublicReferenceDirectory() {
  try {
    const [
      agencies,
      hotlines,
      commodityCats,
      modes,
      incidentCats,
      activeAlerts,
      publishedPrograms,
      verifiedPriceCount,
    ] = await Promise.all([
      db.select().from(governmentAgencies).orderBy(asc(governmentAgencies.acronym)),
      db.select().from(emergencyContacts).orderBy(asc(emergencyContacts.id)),
      db.select().from(commodityCategories).orderBy(asc(commodityCategories.sortOrder)),
      db.select().from(transportModes).where(eq(transportModes.isActive, true)).orderBy(asc(transportModes.name)),
      db.select().from(incidentCategories).orderBy(asc(incidentCategories.name)),
      db
        .select()
        .from(emergencyAlerts)
        .where(eq(emergencyAlerts.isActive, true))
        .orderBy(desc(emergencyAlerts.publishedAt))
        .limit(10),
      db
        .select({
          id: assistancePrograms.id,
          title: assistancePrograms.title,
          summary: assistancePrograms.summary,
          eligibility: assistancePrograms.eligibility,
          requirements: assistancePrograms.requirements,
          applicationInstructions: assistancePrograms.applicationInstructions,
          officialSourceUrl: assistancePrograms.officialSourceUrl,
          deadlineNote: assistancePrograms.deadlineNote,
          lastVerifiedAt: assistancePrograms.lastVerifiedAt,
          agencyAcronym: governmentAgencies.acronym,
          agencyName: governmentAgencies.name,
        })
        .from(assistancePrograms)
        .innerJoin(governmentAgencies, eq(assistancePrograms.agencyId, governmentAgencies.id))
        .where(eq(assistancePrograms.publicationStatus, 'published'))
        .orderBy(desc(assistancePrograms.lastVerifiedAt))
        .limit(20),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(commodityPrices)
        .where(eq(commodityPrices.verificationStatus, 'verified')),
    ]);

    return {
      agencies,
      emergencyContacts: hotlines,
      commodityCategories: commodityCats,
      transportModes: modes,
      incidentCategories: incidentCats,
      activeAlerts,
      publishedPrograms,
      stats: {
        agenciesCount: agencies.length,
        commodityCategoriesCount: commodityCats.length,
        transportModesCount: modes.length,
        incidentCategoriesCount: incidentCats.length,
        activeAlertsCount: activeAlerts.length,
        publishedProgramsCount: publishedPrograms.length,
        verifiedPricesCount: verifiedPriceCount[0]?.count ?? 0,
      },
    };
  } catch (error) {
    console.error('Failed to fetch public directory:', error);
    throw new Error('Unable to load public reference data right now.', { cause: error });
  }
}

export async function getCitizenDashboardSummary(userId: number) {
  try {
    const [
      routesCount,
      unreadNotifs,
      userPriceSubs,
      userReports,
      savedProgramsCount,
      budgetCats,
      profileRows,
      recentNotifs,
      recentActivity,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(userSavedRoutes)
        .where(eq(userSavedRoutes.userId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(priceSubmissions)
        .where(eq(priceSubmissions.submittedByUserId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityReports)
        .where(eq(communityReports.reporterUserId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(savedAssistancePrograms)
        .where(eq(savedAssistancePrograms.userId, userId)),
      db.select().from(budgetCategories).orderBy(asc(budgetCategories.type), asc(budgetCategories.name)),
      db
        .select({
          phone: userProfiles.phone,
          region: userProfiles.region,
          province: userProfiles.province,
          cityMunicipality: userProfiles.cityMunicipality,
          barangay: userProfiles.barangay,
        })
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId))
        .limit(1),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt))
        .limit(5),
      db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(eq(auditLogs.actorUserId, userId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(8),
    ]);

    const profile = profileRows[0];
    const missingFields: string[] = [];
    if (!profile?.region) missingFields.push('Region');
    if (!profile?.province) missingFields.push('Province');
    if (!profile?.cityMunicipality) missingFields.push('City / Municipality');
    if (!profile?.barangay) missingFields.push('Barangay');
    if (!profile?.phone) missingFields.push('Mobile number');

    const totalFields = 5;
    const completedFields = totalFields - missingFields.length;

    return {
      counts: {
        savedRoutes: routesCount[0]?.count ?? 0,
        unreadNotifications: unreadNotifs[0]?.count ?? 0,
        priceSubmissions: userPriceSubs[0]?.count ?? 0,
        communityReports: userReports[0]?.count ?? 0,
        savedPrograms: savedProgramsCount[0]?.count ?? 0,
      },
      profileCompleteness: {
        completedFields,
        totalFields,
        percentage: Math.round((completedFields / totalFields) * 100),
        missingFields,
      },
      recentNotifications: recentNotifs,
      recentActivity,
      budgetCategories: budgetCats,
    };
  } catch (error) {
    console.error('Failed to fetch citizen dashboard summary:', error);
    throw new Error('Unable to load dashboard summary right now.', { cause: error });
  }
}

export async function getAdminSystemOverview() {
  try {
    const [userCount, roleList, pendingPrices, pendingReports] = await Promise.all([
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
    ]);

    return {
      usersCount: userCount[0]?.count ?? 0,
      roles: roleList,
      pendingPriceSubmissions: pendingPrices[0]?.count ?? 0,
      pendingCommunityReports: pendingReports[0]?.count ?? 0,
    };
  } catch (error) {
    console.error('Failed to fetch admin overview:', error);
    throw new Error('Unable to load system overview right now.', { cause: error });
  }
}

export async function listUserNotifications(userId: number, filter: 'all' | 'unread' = 'all') {
  try {
    const whereClause =
      filter === 'unread'
        ? and(eq(notifications.userId, userId), eq(notifications.isRead, false))
        : eq(notifications.userId, userId);

    return await db
      .select()
      .from(notifications)
      .where(whereClause)
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Failed to list notifications:', error);
    throw new Error('Unable to load notifications right now.', { cause: error });
  }
}

export async function markNotificationRead(userId: number, notificationId: number) {
  try {
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Failed to mark notification read:', error);
    throw new Error('Unable to update notification right now.', { cause: error });
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    const updated = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });
    return updated.length;
  } catch (error) {
    console.error('Failed to mark all notifications read:', error);
    throw new Error('Unable to update notifications right now.', { cause: error });
  }
}

export async function deleteNotification(userId: number, notificationId: number) {
  try {
    const [deleted] = await db
      .delete(notifications)
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    return deleted ?? null;
  } catch (error) {
    console.error('Failed to delete notification:', error);
    throw new Error('Unable to delete notification right now.', { cause: error });
  }
}

export async function listUserActivityLogs(userId: number, limitCount = 20) {
  try {
    return await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.actorUserId, userId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(Math.max(limitCount, 1), 50));
  } catch (error) {
    console.error('Failed to list activity logs:', error);
    throw new Error('Unable to load account activity right now.', { cause: error });
  }
}
