import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  commodities,
  commodityCategories,
  commodityPrices,
  establishments,
  notifications,
  priceSubmissions,
} from './schema.ts';

function toMoney(val: string | number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

export async function listCommodities(params: { categorySlug?: string; search?: string }) {
  try {
    const conditions = [eq(commodities.isActive, true)];
    if (params.categorySlug) {
      conditions.push(eq(commodityCategories.slug, params.categorySlug));
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(
        or(ilike(commodities.name, q), ilike(commodities.description, q))!,
      );
    }

    const rows = await db
      .select({
        id: commodities.id,
        slug: commodities.slug,
        name: commodities.name,
        standardUnit: commodities.standardUnit,
        description: commodities.description,
        categoryId: commodityCategories.id,
        categorySlug: commodityCategories.slug,
        categoryName: commodityCategories.name,
        verifiedCount: sql<number>`(
          SELECT count(*)::int FROM commodity_prices cp
          WHERE cp.commodity_id = ${commodities.id} AND cp.verification_status = 'verified'
        )`,
        latestVerifiedPrice: sql<string | null>`(
          SELECT cp.price::text FROM commodity_prices cp
          WHERE cp.commodity_id = ${commodities.id} AND cp.verification_status = 'verified'
          ORDER BY cp.observed_on DESC, cp.id DESC LIMIT 1
        )`,
        latestObservedOn: sql<string | null>`(
          SELECT cp.observed_on FROM commodity_prices cp
          WHERE cp.commodity_id = ${commodities.id} AND cp.verification_status = 'verified'
          ORDER BY cp.observed_on DESC, cp.id DESC LIMIT 1
        )`,
      })
      .from(commodities)
      .innerJoin(commodityCategories, eq(commodities.categoryId, commodityCategories.id))
      .where(and(...conditions))
      .orderBy(asc(commodityCategories.sortOrder), asc(commodities.name));

    return rows.map((r) => ({
      ...r,
      latestVerifiedPrice: r.latestVerifiedPrice !== null ? toMoney(r.latestVerifiedPrice) : null,
    }));
  } catch (error) {
    console.error('Failed to list commodities:', error);
    throw new Error('Unable to load commodity catalog.', { cause: error });
  }
}

export async function listVerifiedPrices(params: {
  commodityId?: number;
  city?: string;
  search?: string;
}) {
  try {
    const conditions = [eq(commodityPrices.verificationStatus, 'verified')];
    if (params.commodityId) conditions.push(eq(commodityPrices.commodityId, params.commodityId));
    if (params.city && params.city.trim()) {
      conditions.push(ilike(establishments.cityMunicipality, `%${params.city.trim()}%`));
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      conditions.push(
        or(ilike(commodities.name, q), ilike(establishments.name, q), ilike(establishments.cityMunicipality, q))!,
      );
    }

    const rows = await db
      .select({
        id: commodityPrices.id,
        commodityId: commodities.id,
        commodityName: commodities.name,
        categoryName: commodityCategories.name,
        establishmentId: establishments.id,
        establishmentName: establishments.name,
        cityMunicipality: establishments.cityMunicipality,
        price: commodityPrices.price,
        unit: commodityPrices.unit,
        observedOn: commodityPrices.observedOn,
        sourceType: commodityPrices.sourceType,
        verificationStatus: commodityPrices.verificationStatus,
        lastVerifiedAt: commodityPrices.lastVerifiedAt,
      })
      .from(commodityPrices)
      .innerJoin(commodities, eq(commodityPrices.commodityId, commodities.id))
      .innerJoin(commodityCategories, eq(commodities.categoryId, commodityCategories.id))
      .innerJoin(establishments, eq(commodityPrices.establishmentId, establishments.id))
      .where(and(...conditions))
      .orderBy(desc(commodityPrices.observedOn), desc(commodityPrices.id))
      .limit(100);

    return rows.map((r) => ({ ...r, price: toMoney(r.price) }));
  } catch (error) {
    console.error('Failed to list prices:', error);
    throw new Error('Unable to load verified price records.', { cause: error });
  }
}

export async function getCommodityPriceHistory(commodityId: number) {
  try {
    const rows = await db
      .select({
        id: commodityPrices.id,
        price: commodityPrices.price,
        unit: commodityPrices.unit,
        observedOn: commodityPrices.observedOn,
        establishmentName: establishments.name,
        cityMunicipality: establishments.cityMunicipality,
        sourceType: commodityPrices.sourceType,
        verificationStatus: commodityPrices.verificationStatus,
        lastVerifiedAt: commodityPrices.lastVerifiedAt,
      })
      .from(commodityPrices)
      .innerJoin(establishments, eq(commodityPrices.establishmentId, establishments.id))
      .where(and(eq(commodityPrices.commodityId, commodityId), eq(commodityPrices.verificationStatus, 'verified')))
      .orderBy(asc(commodityPrices.observedOn), asc(commodityPrices.id))
      .limit(120);

    return rows.map((r) => ({ ...r, price: toMoney(r.price) }));
  } catch (error) {
    console.error('Failed to load commodity history:', error);
    throw new Error('Unable to load price history.', { cause: error });
  }
}

export async function createPriceSubmission(
  userId: number,
  data: {
    commodityId: number;
    establishmentName: string;
    cityMunicipality: string;
    price: number;
    unit: string;
    observedOn: string;
    notes: string | null;
  },
) {
  const [inserted] = await db
    .insert(priceSubmissions)
    .values({
      submittedByUserId: userId,
      commodityId: data.commodityId,
      establishmentName: data.establishmentName,
      cityMunicipality: data.cityMunicipality,
      price: data.price.toFixed(2),
      unit: data.unit,
      observedOn: data.observedOn,
      notes: data.notes,
      status: 'pending',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: userId,
    action: 'price_submission.created',
    entityType: 'price_submissions',
    entityId: String(inserted.id),
    metadata: JSON.stringify({ commodityId: data.commodityId, city: data.cityMunicipality }),
  });

  return { ...inserted, price: toMoney(inserted.price) };
}

export async function listUserPriceSubmissions(userId: number) {
  const rows = await db
    .select({
      id: priceSubmissions.id,
      commodityId: commodities.id,
      commodityName: commodities.name,
      establishmentName: priceSubmissions.establishmentName,
      cityMunicipality: priceSubmissions.cityMunicipality,
      price: priceSubmissions.price,
      unit: priceSubmissions.unit,
      observedOn: priceSubmissions.observedOn,
      notes: priceSubmissions.notes,
      status: priceSubmissions.status,
      reviewNotes: priceSubmissions.reviewNotes,
      reviewedAt: priceSubmissions.reviewedAt,
      createdAt: priceSubmissions.createdAt,
    })
    .from(priceSubmissions)
    .innerJoin(commodities, eq(priceSubmissions.commodityId, commodities.id))
    .where(eq(priceSubmissions.submittedByUserId, userId))
    .orderBy(desc(priceSubmissions.createdAt))
    .limit(100);

  return rows.map((r) => ({ ...r, price: toMoney(r.price) }));
}

export async function listModerationPriceQueue(status?: 'pending' | 'under_review' | 'verified' | 'rejected') {
  const whereClause = status ? eq(priceSubmissions.status, status) : undefined;
  const rows = await db
    .select({
      id: priceSubmissions.id,
      submittedByUserId: priceSubmissions.submittedByUserId,
      commodityId: commodities.id,
      commodityName: commodities.name,
      establishmentName: priceSubmissions.establishmentName,
      cityMunicipality: priceSubmissions.cityMunicipality,
      price: priceSubmissions.price,
      unit: priceSubmissions.unit,
      observedOn: priceSubmissions.observedOn,
      notes: priceSubmissions.notes,
      status: priceSubmissions.status,
      reviewNotes: priceSubmissions.reviewNotes,
      reviewedAt: priceSubmissions.reviewedAt,
      createdAt: priceSubmissions.createdAt,
    })
    .from(priceSubmissions)
    .innerJoin(commodities, eq(priceSubmissions.commodityId, commodities.id))
    .where(whereClause)
    .orderBy(desc(priceSubmissions.createdAt))
    .limit(100);

  return rows.map((r) => ({ ...r, price: toMoney(r.price) }));
}

export async function reviewPriceSubmission(
  moderatorUserId: number,
  submissionId: number,
  decision: 'verified' | 'rejected' | 'under_review',
  reviewNotes: string | null,
) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(priceSubmissions)
      .where(eq(priceSubmissions.id, submissionId))
      .limit(1);

    if (!existing) return null;

    const [updated] = await tx
      .update(priceSubmissions)
      .set({
        status: decision,
        reviewedByUserId: moderatorUserId,
        reviewNotes,
        reviewedAt: new Date(),
      })
      .where(eq(priceSubmissions.id, submissionId))
      .returning();

    // Immutable historical price record created ONLY when approved/verified
    if (decision === 'verified' && existing.status !== 'verified') {
      const [foundEst] = await tx
        .select()
        .from(establishments)
        .where(
          and(
            ilike(establishments.name, existing.establishmentName),
            ilike(establishments.cityMunicipality, existing.cityMunicipality),
          ),
        )
        .limit(1);

      let estId = foundEst?.id;
      if (!estId) {
        const [newEst] = await tx
          .insert(establishments)
          .values({
            name: existing.establishmentName,
            establishmentType: 'Market / Retail',
            cityMunicipality: existing.cityMunicipality,
            province: 'Unspecified',
            region: 'Philippines',
            isVerified: true,
          })
          .returning();
        estId = newEst.id;
      }

      await tx.insert(commodityPrices).values({
        commodityId: existing.commodityId,
        establishmentId: estId,
        price: existing.price,
        unit: existing.unit,
        observedOn: existing.observedOn,
        sourceType: 'community',
        verificationStatus: 'verified',
        lastVerifiedAt: new Date(),
      });
    }

    await tx.insert(notifications).values({
      userId: existing.submittedByUserId,
      title: `Price submission ${decision}`,
      body: `Your submission for ${existing.establishmentName} (${existing.cityMunicipality}) on ${existing.observedOn} is now marked ${decision}.`,
      category: 'presyo',
      isRead: false,
    });

    await tx.insert(auditLogs).values({
      actorUserId: moderatorUserId,
      action: `price_submission.${decision}`,
      entityType: 'price_submissions',
      entityId: String(submissionId),
      metadata: JSON.stringify({ reviewNotes }),
    });

    return { ...updated, price: toMoney(updated.price) };
  });
}
