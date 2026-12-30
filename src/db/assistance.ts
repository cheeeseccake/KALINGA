import { and, asc, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  assistancePrograms,
  auditLogs,
  governmentAgencies,
  savedAssistancePrograms,
} from './schema.ts';

export async function listGovernmentAgencies(search?: string) {
  const trimmed = search?.trim();
  const whereClause = trimmed
    ? or(
        ilike(governmentAgencies.acronym, `%${trimmed}%`),
        ilike(governmentAgencies.name, `%${trimmed}%`),
        ilike(governmentAgencies.mandate, `%${trimmed}%`),
      )
    : undefined;

  return await db
    .select({
      id: governmentAgencies.id,
      acronym: governmentAgencies.acronym,
      name: governmentAgencies.name,
      mandate: governmentAgencies.mandate,
      officialWebsite: governmentAgencies.officialWebsite,
      hotline: governmentAgencies.hotline,
      lastVerifiedAt: governmentAgencies.lastVerifiedAt,
    })
    .from(governmentAgencies)
    .where(whereClause)
    .orderBy(asc(governmentAgencies.acronym));
}

export async function listPublishedPrograms(opts?: { agencyId?: number; search?: string }) {
  const conditions = [eq(assistancePrograms.publicationStatus, 'published')];

  if (opts?.agencyId && Number.isInteger(opts.agencyId) && opts.agencyId > 0) {
    conditions.push(eq(assistancePrograms.agencyId, opts.agencyId));
  }

  const trimmed = opts?.search?.trim();
  if (trimmed) {
    conditions.push(
      or(
        ilike(assistancePrograms.title, `%${trimmed}%`),
        ilike(assistancePrograms.summary, `%${trimmed}%`),
        ilike(assistancePrograms.eligibility, `%${trimmed}%`),
        ilike(governmentAgencies.acronym, `%${trimmed}%`),
        ilike(governmentAgencies.name, `%${trimmed}%`),
      )!,
    );
  }

  return await db
    .select({
      id: assistancePrograms.id,
      agencyId: assistancePrograms.agencyId,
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
      agencyWebsite: governmentAgencies.officialWebsite,
      agencyHotline: governmentAgencies.hotline,
    })
    .from(assistancePrograms)
    .innerJoin(governmentAgencies, eq(assistancePrograms.agencyId, governmentAgencies.id))
    .where(and(...conditions))
    .orderBy(desc(assistancePrograms.lastVerifiedAt), desc(assistancePrograms.id))
    .limit(100);
}

export async function getPublishedProgramById(programId: number) {
  const [row] = await db
    .select({
      id: assistancePrograms.id,
      agencyId: assistancePrograms.agencyId,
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
      agencyWebsite: governmentAgencies.officialWebsite,
      agencyHotline: governmentAgencies.hotline,
    })
    .from(assistancePrograms)
    .innerJoin(governmentAgencies, eq(assistancePrograms.agencyId, governmentAgencies.id))
    .where(
      and(
        eq(assistancePrograms.id, programId),
        eq(assistancePrograms.publicationStatus, 'published'),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function listUserSavedPrograms(userId: number) {
  return await db
    .select({
      id: assistancePrograms.id,
      agencyId: assistancePrograms.agencyId,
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
      agencyWebsite: governmentAgencies.officialWebsite,
      agencyHotline: governmentAgencies.hotline,
      savedAt: savedAssistancePrograms.savedAt,
    })
    .from(savedAssistancePrograms)
    .innerJoin(assistancePrograms, eq(savedAssistancePrograms.programId, assistancePrograms.id))
    .innerJoin(governmentAgencies, eq(assistancePrograms.agencyId, governmentAgencies.id))
    .where(
      and(
        eq(savedAssistancePrograms.userId, userId),
        eq(assistancePrograms.publicationStatus, 'published'),
      ),
    )
    .orderBy(desc(savedAssistancePrograms.savedAt));
}

export async function saveProgramForUser(userId: number, programId: number) {
  const [program] = await db
    .select({ id: assistancePrograms.id })
    .from(assistancePrograms)
    .where(
      and(
        eq(assistancePrograms.id, programId),
        eq(assistancePrograms.publicationStatus, 'published'),
      ),
    )
    .limit(1);

  if (!program) return null;

  await db
    .insert(savedAssistancePrograms)
    .values({ userId, programId })
    .onConflictDoNothing();

  return await getPublishedProgramById(programId);
}

export async function removeSavedProgramForUser(userId: number, programId: number) {
  const [deleted] = await db
    .delete(savedAssistancePrograms)
    .where(
      and(
        eq(savedAssistancePrograms.userId, userId),
        eq(savedAssistancePrograms.programId, programId),
      ),
    )
    .returning();

  return deleted ?? null;
}

export async function listAllProgramsAdmin() {
  return await db
    .select({
      id: assistancePrograms.id,
      agencyId: assistancePrograms.agencyId,
      title: assistancePrograms.title,
      summary: assistancePrograms.summary,
      eligibility: assistancePrograms.eligibility,
      requirements: assistancePrograms.requirements,
      applicationInstructions: assistancePrograms.applicationInstructions,
      officialSourceUrl: assistancePrograms.officialSourceUrl,
      deadlineNote: assistancePrograms.deadlineNote,
      publicationStatus: assistancePrograms.publicationStatus,
      lastVerifiedAt: assistancePrograms.lastVerifiedAt,
      createdAt: assistancePrograms.createdAt,
      agencyAcronym: governmentAgencies.acronym,
      agencyName: governmentAgencies.name,
      agencyWebsite: governmentAgencies.officialWebsite,
      agencyHotline: governmentAgencies.hotline,
    })
    .from(assistancePrograms)
    .innerJoin(governmentAgencies, eq(assistancePrograms.agencyId, governmentAgencies.id))
    .orderBy(desc(assistancePrograms.createdAt));
}

export async function createAssistanceProgramAdmin(
  adminUserId: number,
  data: {
    agencyId: number;
    title: string;
    summary: string;
    eligibility: string;
    requirements: string;
    applicationInstructions: string;
    officialSourceUrl: string;
    deadlineNote: string | null;
    publicationStatus: 'draft' | 'published' | 'archived';
    lastVerifiedAt: string;
  },
) {
  const [agency] = await db
    .select({ id: governmentAgencies.id })
    .from(governmentAgencies)
    .where(eq(governmentAgencies.id, data.agencyId))
    .limit(1);

  if (!agency) return null;

  const [inserted] = await db
    .insert(assistancePrograms)
    .values({
      agencyId: data.agencyId,
      title: data.title,
      summary: data.summary,
      eligibility: data.eligibility,
      requirements: data.requirements,
      applicationInstructions: data.applicationInstructions,
      officialSourceUrl: data.officialSourceUrl,
      deadlineNote: data.deadlineNote,
      publicationStatus: data.publicationStatus,
      lastVerifiedAt: data.lastVerifiedAt,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: 'assistance_program.created',
    entityType: 'assistance_programs',
    entityId: String(inserted.id),
    metadata: JSON.stringify({
      agencyId: data.agencyId,
      publicationStatus: data.publicationStatus,
    }),
  });

  return inserted;
}

export async function updateAssistanceProgramAdmin(
  adminUserId: number,
  programId: number,
  data: Partial<{
    agencyId: number;
    title: string;
    summary: string;
    eligibility: string;
    requirements: string;
    applicationInstructions: string;
    officialSourceUrl: string;
    deadlineNote: string | null;
    publicationStatus: 'draft' | 'published' | 'archived';
    lastVerifiedAt: string;
  }>,
) {
  if (data.agencyId !== undefined) {
    const [agency] = await db
      .select({ id: governmentAgencies.id })
      .from(governmentAgencies)
      .where(eq(governmentAgencies.id, data.agencyId))
      .limit(1);
    if (!agency) return { error: 'agency_not_found' as const };
  }

  const [existing] = await db
    .select({ id: assistancePrograms.id })
    .from(assistancePrograms)
    .where(eq(assistancePrograms.id, programId))
    .limit(1);

  if (!existing) return { error: 'not_found' as const };

  const [updated] = await db
    .update(assistancePrograms)
    .set(data)
    .where(eq(assistancePrograms.id, programId))
    .returning();

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: 'assistance_program.updated',
    entityType: 'assistance_programs',
    entityId: String(programId),
    metadata: JSON.stringify({
      fields: Object.keys(data),
      publicationStatus: updated.publicationStatus,
    }),
  });

  return { program: updated };
}

export async function deleteAssistanceProgramAdmin(adminUserId: number, programId: number) {
  const [deleted] = await db
    .delete(assistancePrograms)
    .where(eq(assistancePrograms.id, programId))
    .returning();

  if (!deleted) return null;

  await db.insert(auditLogs).values({
    actorUserId: adminUserId,
    action: 'assistance_program.deleted',
    entityType: 'assistance_programs',
    entityId: String(programId),
    metadata: JSON.stringify({ title: deleted.title }),
  });

  return deleted;
}
