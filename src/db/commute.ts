import { and, desc, eq, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  commuteExpenses,
  transportDisruptions,
  transportModes,
  userSavedRoutes,
} from './schema.ts';

function toMoney(val: string | number | null | undefined): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

export async function listUserSavedRoutes(userId: number) {
  const rows = await db
    .select({
      id: userSavedRoutes.id,
      modeId: userSavedRoutes.modeId,
      modeName: transportModes.name,
      modeSlug: transportModes.slug,
      name: userSavedRoutes.name,
      originLabel: userSavedRoutes.originLabel,
      destinationLabel: userSavedRoutes.destinationLabel,
      farePerTrip: userSavedRoutes.farePerTrip,
      dailyTrips: userSavedRoutes.dailyTrips,
      commuteDaysPerMonth: userSavedRoutes.commuteDaysPerMonth,
      isFavorite: userSavedRoutes.isFavorite,
      createdAt: userSavedRoutes.createdAt,
    })
    .from(userSavedRoutes)
    .innerJoin(transportModes, eq(userSavedRoutes.modeId, transportModes.id))
    .where(eq(userSavedRoutes.userId, userId))
    .orderBy(desc(userSavedRoutes.isFavorite), desc(userSavedRoutes.updatedAt));

  return rows.map((r) => {
    const fare = toMoney(r.farePerTrip);
    const dailyCost = toMoney(fare * r.dailyTrips);
    const monthlyEstimate = toMoney(dailyCost * r.commuteDaysPerMonth);
    return { ...r, farePerTrip: fare, dailyCost, monthlyEstimate };
  });
}

export async function createSavedRoute(
  userId: number,
  data: {
    modeId: number;
    name: string;
    originLabel: string;
    destinationLabel: string;
    farePerTrip: number;
    dailyTrips: number;
    commuteDaysPerMonth: number;
    isFavorite?: boolean;
  },
) {
  const [inserted] = await db
    .insert(userSavedRoutes)
    .values({
      userId,
      modeId: data.modeId,
      name: data.name,
      originLabel: data.originLabel,
      destinationLabel: data.destinationLabel,
      farePerTrip: data.farePerTrip.toFixed(2),
      dailyTrips: data.dailyTrips,
      commuteDaysPerMonth: data.commuteDaysPerMonth,
      isFavorite: data.isFavorite ?? false,
      updatedAt: new Date(),
    })
    .returning();
  return inserted;
}

export async function toggleSavedRouteFavorite(userId: number, id: number, isFavorite: boolean) {
  const [updated] = await db
    .update(userSavedRoutes)
    .set({ isFavorite, updatedAt: new Date() })
    .where(and(eq(userSavedRoutes.id, id), eq(userSavedRoutes.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function deleteSavedRoute(userId: number, id: number) {
  const [deleted] = await db
    .delete(userSavedRoutes)
    .where(and(eq(userSavedRoutes.id, id), eq(userSavedRoutes.userId, userId)))
    .returning({ id: userSavedRoutes.id });
  return deleted ?? null;
}

export async function listUserCommuteExpenses(userId: number) {
  const rows = await db
    .select({
      id: commuteExpenses.id,
      routeId: commuteExpenses.routeId,
      modeId: commuteExpenses.modeId,
      modeName: transportModes.name,
      tripDate: commuteExpenses.tripDate,
      tripsCount: commuteExpenses.tripsCount,
      farePerTrip: commuteExpenses.farePerTrip,
      totalCost: commuteExpenses.totalCost,
      notes: commuteExpenses.notes,
      createdAt: commuteExpenses.createdAt,
    })
    .from(commuteExpenses)
    .innerJoin(transportModes, eq(commuteExpenses.modeId, transportModes.id))
    .where(eq(commuteExpenses.userId, userId))
    .orderBy(desc(commuteExpenses.tripDate), desc(commuteExpenses.id))
    .limit(120);

  const normalized = rows.map((r) => ({
    ...r,
    farePerTrip: toMoney(r.farePerTrip),
    totalCost: toMoney(r.totalCost),
  }));

  const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const monthlyTotal = toMoney(
    normalized
      .filter((r) => r.tripDate.startsWith(currentMonth))
      .reduce((sum, r) => sum + r.totalCost, 0),
  );

  return { expenses: normalized, monthlyTotal, currentMonth };
}

export async function createCommuteExpense(
  userId: number,
  data: {
    routeId: number | null;
    modeId: number;
    tripDate: string;
    tripsCount: number;
    farePerTrip: number;
    notes: string | null;
  },
) {
  const totalCost = toMoney(data.farePerTrip * data.tripsCount);
  const [inserted] = await db
    .insert(commuteExpenses)
    .values({
      userId,
      routeId: data.routeId,
      modeId: data.modeId,
      tripDate: data.tripDate,
      tripsCount: data.tripsCount,
      farePerTrip: data.farePerTrip.toFixed(2),
      totalCost: totalCost.toFixed(2),
      notes: data.notes,
    })
    .returning();
  return { ...inserted, farePerTrip: toMoney(inserted.farePerTrip), totalCost };
}

export async function deleteCommuteExpense(userId: number, id: number) {
  const [deleted] = await db
    .delete(commuteExpenses)
    .where(and(eq(commuteExpenses.id, id), eq(commuteExpenses.userId, userId)))
    .returning({ id: commuteExpenses.id });
  return deleted ?? null;
}

export async function listTransportDisruptionsForUser(userId: number) {
  return await db
    .select({
      id: transportDisruptions.id,
      reportedByUserId: transportDisruptions.reportedByUserId,
      modeId: transportDisruptions.modeId,
      modeName: transportModes.name,
      title: transportDisruptions.title,
      areaLabel: transportDisruptions.areaLabel,
      description: transportDisruptions.description,
      status: transportDisruptions.status,
      createdAt: transportDisruptions.createdAt,
    })
    .from(transportDisruptions)
    .leftJoin(transportModes, eq(transportDisruptions.modeId, transportModes.id))
    .where(or(eq(transportDisruptions.status, 'verified'), eq(transportDisruptions.reportedByUserId, userId)))
    .orderBy(desc(transportDisruptions.createdAt))
    .limit(50);
}

export async function createTransportDisruption(
  userId: number,
  data: { modeId: number | null; title: string; areaLabel: string; description: string },
) {
  const [inserted] = await db
    .insert(transportDisruptions)
    .values({
      reportedByUserId: userId,
      modeId: data.modeId,
      title: data.title,
      areaLabel: data.areaLabel,
      description: data.description,
      status: 'pending',
    })
    .returning();
  return inserted;
}
