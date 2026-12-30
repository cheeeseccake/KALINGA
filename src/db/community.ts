import { and, desc, eq, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  communityReports,
  emergencyAlerts,
  incidentCategories,
  notifications,
} from './schema.ts';

function toCoord(val: string | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(3)) : null; // Round to ~110m approximate area for privacy
}

export async function listPublicCommunityAlerts() {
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
      expiresAt: emergencyAlerts.expiresAt,
      isActive: emergencyAlerts.isActive,
    })
    .from(emergencyAlerts)
    .innerJoin(incidentCategories, eq(emergencyAlerts.categoryId, incidentCategories.id))
    .where(eq(emergencyAlerts.isActive, true))
    .orderBy(desc(emergencyAlerts.publishedAt))
    .limit(50);
}

export async function listCommunityReportsForUser(userId: number, categorySlug?: string) {
  const baseVisibility = or(
    eq(communityReports.status, 'verified'),
    eq(communityReports.reporterUserId, userId),
  )!;
  const whereClause = categorySlug
    ? and(baseVisibility, eq(incidentCategories.slug, categorySlug))
    : baseVisibility;

  const rows = await db
    .select({
      id: communityReports.id,
      reporterUserId: communityReports.reporterUserId,
      categoryId: communityReports.categoryId,
      categorySlug: incidentCategories.slug,
      categoryName: incidentCategories.name,
      title: communityReports.title,
      description: communityReports.description,
      approximateArea: communityReports.approximateArea,
      cityMunicipality: communityReports.cityMunicipality,
      latitude: communityReports.latitude,
      longitude: communityReports.longitude,
      status: communityReports.status,
      reviewNotes: communityReports.reviewNotes,
      reviewedAt: communityReports.reviewedAt,
      createdAt: communityReports.createdAt,
    })
    .from(communityReports)
    .innerJoin(incidentCategories, eq(communityReports.categoryId, incidentCategories.id))
    .where(whereClause)
    .orderBy(desc(communityReports.createdAt))
    .limit(100);

  return rows.map((r) => ({
    ...r,
    isOwn: r.reporterUserId === userId,
    latitude: toCoord(r.latitude),
    longitude: toCoord(r.longitude),
  }));
}

export async function listPublicVerifiedReports(categorySlug?: string) {
  const whereClause = categorySlug
    ? and(eq(communityReports.status, 'verified'), eq(incidentCategories.slug, categorySlug))
    : eq(communityReports.status, 'verified');

  const rows = await db
    .select({
      id: communityReports.id,
      categoryId: communityReports.categoryId,
      categorySlug: incidentCategories.slug,
      categoryName: incidentCategories.name,
      title: communityReports.title,
      description: communityReports.description,
      approximateArea: communityReports.approximateArea,
      cityMunicipality: communityReports.cityMunicipality,
      latitude: communityReports.latitude,
      longitude: communityReports.longitude,
      status: communityReports.status,
      reviewedAt: communityReports.reviewedAt,
      createdAt: communityReports.createdAt,
    })
    .from(communityReports)
    .innerJoin(incidentCategories, eq(communityReports.categoryId, incidentCategories.id))
    .where(whereClause)
    .orderBy(desc(communityReports.createdAt))
    .limit(100);

  return rows.map((r) => ({
    ...r,
    latitude: toCoord(r.latitude),
    longitude: toCoord(r.longitude),
  }));
}

export async function createCommunityReport(
  userId: number,
  data: {
    categoryId: number;
    title: string;
    description: string;
    approximateArea: string;
    cityMunicipality: string;
    latitude: number | null;
    longitude: number | null;
  },
) {
  // Round coordinates to 3 decimal places (~110m) to avoid exposing precise addresses
  const approxLat = data.latitude !== null ? data.latitude.toFixed(3) : null;
  const approxLng = data.longitude !== null ? data.longitude.toFixed(3) : null;

  const [inserted] = await db
    .insert(communityReports)
    .values({
      reporterUserId: userId,
      categoryId: data.categoryId,
      title: data.title,
      description: data.description,
      approximateArea: data.approximateArea,
      cityMunicipality: data.cityMunicipality,
      latitude: approxLat,
      longitude: approxLng,
      status: 'pending',
      updatedAt: new Date(),
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: userId,
    action: 'community_report.created',
    entityType: 'community_reports',
    entityId: String(inserted.id),
    metadata: JSON.stringify({ categoryId: data.categoryId, city: data.cityMunicipality }),
  });

  return {
    ...inserted,
    latitude: toCoord(inserted.latitude),
    longitude: toCoord(inserted.longitude),
  };
}

export async function listModerationReportsQueue(
  status?: 'pending' | 'under_review' | 'verified' | 'rejected' | 'archived',
) {
  const whereClause = status ? eq(communityReports.status, status) : undefined;
  const rows = await db
    .select({
      id: communityReports.id,
      reporterUserId: communityReports.reporterUserId,
      categoryId: communityReports.categoryId,
      categoryName: incidentCategories.name,
      title: communityReports.title,
      description: communityReports.description,
      approximateArea: communityReports.approximateArea,
      cityMunicipality: communityReports.cityMunicipality,
      latitude: communityReports.latitude,
      longitude: communityReports.longitude,
      status: communityReports.status,
      reviewNotes: communityReports.reviewNotes,
      reviewedAt: communityReports.reviewedAt,
      createdAt: communityReports.createdAt,
    })
    .from(communityReports)
    .innerJoin(incidentCategories, eq(communityReports.categoryId, incidentCategories.id))
    .where(whereClause)
    .orderBy(desc(communityReports.createdAt))
    .limit(100);

  return rows.map((r) => ({
    ...r,
    latitude: toCoord(r.latitude),
    longitude: toCoord(r.longitude),
  }));
}

export async function reviewCommunityReport(
  moderatorUserId: number,
  reportId: number,
  decision: 'under_review' | 'verified' | 'rejected' | 'archived',
  reviewNotes: string | null,
) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(communityReports)
      .where(eq(communityReports.id, reportId))
      .limit(1);

    if (!existing) return null;

    const [updated] = await tx
      .update(communityReports)
      .set({
        status: decision,
        reviewedByUserId: moderatorUserId,
        reviewNotes,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(communityReports.id, reportId))
      .returning();

    await tx.insert(notifications).values({
      userId: existing.reporterUserId,
      title: `Community report ${decision.replace('_', ' ')}`,
      body: `Your report "${existing.title}" (${existing.approximateArea}, ${existing.cityMunicipality}) is now marked ${decision.replace('_', ' ')}.`,
      category: 'bantay_bayan',
      isRead: false,
    });

    await tx.insert(auditLogs).values({
      actorUserId: moderatorUserId,
      action: `community_report.${decision}`,
      entityType: 'community_reports',
      entityId: String(reportId),
      metadata: JSON.stringify({ reviewNotes }),
    });

    return {
      ...updated,
      latitude: toCoord(updated.latitude),
      longitude: toCoord(updated.longitude),
    };
  });
}

export async function createEmergencyAlert(
  adminUserId: number,
  data: {
    categoryId: number;
    title: string;
    summary: string;
    affectedArea: string;
    severity: 'advisory' | 'watch' | 'warning' | 'critical';
    officialSource: string;
    sourceUrl: string | null;
  },
) {
  const [inserted] = await db
    .insert(emergencyAlerts)
    .values({
      createdByUserId: adminUserId,
      categoryId: data.categoryId,
      title: data.title,
      summary: data.summary,
      affectedArea: data.affectedArea,
      severity: data.severity,
      officialSource: data.officialSource,
      sourceUrl: data.sourceUrl,
      isActive: true,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: 'emergency_alert.published',
    entityType: 'emergency_alerts',
    entityId: String(inserted.id),
    metadata: JSON.stringify({ severity: data.severity, source: data.officialSource }),
  });

  return inserted;
}
