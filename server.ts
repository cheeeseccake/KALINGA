import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, requireRoles, type AuthRequest } from './src/middleware/auth.ts';
import {
  deleteNotification,
  getAdminSystemOverview,
  getCitizenDashboardSummary,
  getPublicReferenceDirectory,
  listUserActivityLogs,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './src/db/queries.ts';
import { updateUserProfile } from './src/db/users.ts';
import {
  calculateDeductionBreakdown,
  createBudgetTransaction,
  createRecurringBill,
  createSavingsGoal,
  deleteBudgetTransaction,
  deleteHouseholdBudget,
  deleteRecurringBill,
  deleteSavingsGoal,
  getActiveDeductionRules,
  getBudgetWorkspace,
  toggleRecurringBill,
  updateSavingsGoalAmount,
  upsertHouseholdBudget,
  upsertSalaryProfile,
} from './src/db/budget.ts';
import {
  createPriceSubmission,
  getCommodityPriceHistory,
  listCommodities,
  listModerationPriceQueue,
  listUserPriceSubmissions,
  listVerifiedPrices,
  reviewPriceSubmission,
} from './src/db/presyo.ts';
import {
  createCommuteExpense,
  createSavedRoute,
  createTransportDisruption,
  deleteCommuteExpense,
  deleteSavedRoute,
  listTransportDisruptionsForUser,
  listUserCommuteExpenses,
  listUserSavedRoutes,
  toggleSavedRouteFavorite,
} from './src/db/commute.ts';
import {
  createCommunityReport,
  createEmergencyAlert,
  listCommunityReportsForUser,
  listModerationReportsQueue,
  listPublicCommunityAlerts,
  listPublicVerifiedReports,
  reviewCommunityReport,
} from './src/db/community.ts';
import {
  createAssistanceProgramAdmin,
  deleteAssistanceProgramAdmin,
  getPublishedProgramById,
  listAllProgramsAdmin,
  listGovernmentAgencies,
  listPublishedPrograms,
  listUserSavedPrograms,
  removeSavedProgramForUser,
  saveProgramForUser,
  updateAssistanceProgramAdmin,
} from './src/db/assistance.ts';
import {
  getEnrichedAdminOverview,
  listAllAlertsAdmin,
  listAuditLogsAdmin,
  listUsersWithRolesAdmin,
  setEmergencyAlertActiveAdmin,
  setUserActiveStatusAdmin,
  updateUserRolesAdmin,
} from './src/db/admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers for civic-tech API
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Validation schemas
const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  region: z.string().trim().max(100).nullable().optional(),
  province: z.string().trim().max(100).nullable().optional(),
  cityMunicipality: z.string().trim().max(120).nullable().optional(),
  barangay: z.string().trim().max(120).nullable().optional(),
  preferredCommuteDays: z.number().int().min(1).max(31).optional(),
  notificationsEnabled: z.boolean().optional(),
});

const commuteCalcSchema = z.object({
  farePerTrip: z.number().finite().positive().max(10000),
  dailyTrips: z.number().int().min(1).max(12),
  commuteDays: z.number().int().min(1).max(31),
});

const monthKeyRegex = /^\d{4}-\d{2}$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const salarySchema = z.object({
  grossMonthlySalary: z.number().finite().min(0).max(10000000),
  payFrequency: z.enum(['monthly', 'semi_monthly', 'bi_weekly', 'weekly']).default('semi_monthly'),
  nextPayday: z.string().regex(isoDateRegex).nullable().optional(),
  otherMonthlyDeductions: z.number().finite().min(0).max(10000000).default(0),
});

const budgetAllocSchema = z.object({
  categoryId: z.number().int().positive(),
  monthKey: z.string().regex(monthKeyRegex),
  allocatedAmount: z.number().finite().min(0).max(100000000),
  notes: z.string().trim().max(240).nullable().optional(),
});

const transactionSchema = z.object({
  categoryId: z.number().int().positive(),
  type: z.enum(['income', 'expense', 'savings']),
  amount: z.number().finite().positive().max(100000000),
  description: z.string().trim().min(1).max(200),
  transactionDate: z.string().regex(isoDateRegex),
});

const recurringBillSchema = z.object({
  categoryId: z.number().int().positive(),
  title: z.string().trim().min(1).max(140),
  amount: z.number().finite().positive().max(100000000),
  dueDay: z.number().int().min(1).max(31),
});

const savingsGoalSchema = z.object({
  title: z.string().trim().min(1).max(140),
  targetAmount: z.number().finite().positive().max(100000000),
  currentAmount: z.number().finite().min(0).max(100000000).default(0),
  targetDate: z.string().regex(isoDateRegex).nullable().optional(),
});

const priceSubmissionSchema = z.object({
  commodityId: z.number().int().positive(),
  establishmentName: z.string().trim().min(2).max(140),
  cityMunicipality: z.string().trim().min(2).max(120),
  price: z.number().finite().positive().max(100000),
  unit: z.string().trim().min(1).max(40),
  observedOn: z.string().regex(isoDateRegex),
  notes: z.string().trim().max(300).nullable().optional(),
});

const priceReviewSchema = z.object({
  decision: z.enum(['verified', 'rejected', 'under_review']),
  reviewNotes: z.string().trim().max(300).nullable().optional(),
});

const savedRouteSchema = z.object({
  modeId: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  originLabel: z.string().trim().min(2).max(120),
  destinationLabel: z.string().trim().min(2).max(120),
  farePerTrip: z.number().finite().positive().max(10000),
  dailyTrips: z.number().int().min(1).max(12),
  commuteDaysPerMonth: z.number().int().min(1).max(31),
});

const commuteExpenseSchema = z.object({
  routeId: z.number().int().positive().nullable().optional(),
  modeId: z.number().int().positive(),
  tripDate: z.string().regex(isoDateRegex),
  tripsCount: z.number().int().min(1).max(20),
  farePerTrip: z.number().finite().positive().max(10000),
  notes: z.string().trim().max(240).nullable().optional(),
});

const disruptionSchema = z.object({
  modeId: z.number().int().positive().nullable().optional(),
  title: z.string().trim().min(3).max(140),
  areaLabel: z.string().trim().min(2).max(140),
  description: z.string().trim().min(5).max(500),
});

const communityReportSchema = z.object({
  categoryId: z.number().int().positive(),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(10).max(800),
  approximateArea: z.string().trim().min(2).max(140),
  cityMunicipality: z.string().trim().min(2).max(120),
  latitude: z.number().finite().min(4).max(22).nullable().optional(), // Philippines bounding box
  longitude: z.number().finite().min(116).max(128).nullable().optional(),
});

const reportReviewSchema = z.object({
  decision: z.enum(['under_review', 'verified', 'rejected', 'archived']),
  reviewNotes: z.string().trim().max(300).nullable().optional(),
});

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'URL must use http or https.');

const emergencyAlertSchema = z.object({
  categoryId: z.number().int().positive(),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(800),
  affectedArea: z.string().trim().min(2).max(160),
  severity: z.enum(['advisory', 'watch', 'warning', 'critical']),
  officialSource: z.string().trim().min(2).max(160),
  sourceUrl: safeHttpUrlSchema.nullable().optional(),
});

const adminUserRolesSchema = z.object({
  roles: z.array(z.string().trim().min(1).max(60)).min(1).max(6),
});

const assistanceProgramSchema = z.object({
  agencyId: z.number().int().positive(),
  title: z.string().trim().min(3).max(180),
  summary: z.string().trim().min(10).max(1000),
  eligibility: z.string().trim().min(5).max(1500),
  requirements: z.string().trim().min(5).max(1500),
  applicationInstructions: z.string().trim().min(5).max(2000),
  officialSourceUrl: safeHttpUrlSchema,
  deadlineNote: z.string().trim().max(240).nullable().optional(),
  publicationStatus: z.enum(['draft', 'published', 'archived']).default('draft'),
  lastVerifiedAt: z.string().regex(isoDateRegex),
});

const assistanceProgramUpdateSchema = assistanceProgramSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'Provide at least one field to update.',
);

const savedProgramSchema = z.object({
  programId: z.number().int().positive(),
});

// PUBLIC API v1 endpoints (never expose personal/financial data)
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok', service: 'kalinga-api-v1' });
});

app.get('/api/v1/public/overview', async (_req, res) => {
  try {
    const data = await getPublicReferenceDirectory();
    res.json(data);
  } catch (error) {
    console.error('Error on GET /api/v1/public/overview:', error);
    res.status(500).json({ error: 'Unable to load public reference data.' });
  }
});

// Stateless commute calculation helper matching Phase 1 prompt formulas
app.post('/api/v1/commute/calculate', (req, res) => {
  const parsed = commuteCalcSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please enter valid fare, trip count, and commuting days.',
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  const { farePerTrip, dailyTrips, commuteDays } = parsed.data;
  const dailyExpense = Number((farePerTrip * dailyTrips).toFixed(2));
  const monthlyEstimate = Number((dailyExpense * commuteDays).toFixed(2));
  res.json({
    farePerTrip,
    dailyTrips,
    commuteDays,
    dailyExpense,
    monthlyEstimate,
    disclaimer: 'Estimate only. Verify actual fares with official LTFRB/LRT/MRT/operator notices.',
  });
});

// AUTHENTICATED CITIZEN API v1 endpoints
app.get('/api/v1/user', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.kalingaUser });
});

app.put('/api/v1/user/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid profile details provided.',
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }
  try {
    const profile = await updateUserProfile(req.kalingaUser!.id, parsed.data);
    res.json({ profile });
  } catch (error) {
    console.error('Error on PUT /api/v1/user/profile:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

app.get('/api/v1/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const summary = await getCitizenDashboardSummary(req.kalingaUser!.id);
    res.json({
      user: {
        id: req.kalingaUser!.id,
        displayName: req.kalingaUser!.displayName,
        email: req.kalingaUser!.email,
        roles: req.kalingaUser!.roles,
      },
      ...summary,
    });
  } catch (error) {
    console.error('Error on GET /api/v1/dashboard:', error);
    res.status(500).json({ error: 'Unable to load dashboard.' });
  }
});

app.get('/api/v1/activity', requireAuth, async (req: AuthRequest, res) => {
  try {
    const limitParam = Number(req.query['limit'] ?? 20);
    const items = await listUserActivityLogs(
      req.kalingaUser!.id,
      Number.isFinite(limitParam) ? limitParam : 20,
    );
    res.json({ activity: items });
  } catch (error) {
    console.error('Error on GET /api/v1/activity:', error);
    res.status(500).json({ error: 'Unable to load account activity.' });
  }
});

app.get('/api/v1/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const filter = req.query['filter'] === 'unread' ? 'unread' : 'all';
    const items = await listUserNotifications(req.kalingaUser!.id, filter);
    res.json({ notifications: items });
  } catch (error) {
    console.error('Error on GET /api/v1/notifications:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.post('/api/v1/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    const updatedCount = await markAllNotificationsRead(req.kalingaUser!.id);
    res.json({ updatedCount });
  } catch (error) {
    console.error('Error on POST /api/v1/notifications/read-all:', error);
    res.status(500).json({ error: 'Unable to mark notifications as read.' });
  }
});

app.post('/api/v1/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification identifier.' });
    return;
  }
  try {
    const updated = await markNotificationRead(req.kalingaUser!.id, id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  } catch (error) {
    console.error('Error on POST /api/v1/notifications/:id/read:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.delete('/api/v1/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification identifier.' });
    return;
  }
  try {
    const deleted = await deleteNotification(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/notifications/:id:', error);
    res.status(500).json({ error: 'Unable to delete notification.' });
  }
});

// PRIVATE SAHOD & BUDGET MANAGER ENDPOINTS (Strictly owner-scoped; never public or admin-exposed)
app.get('/api/v1/budget/workspace', requireAuth, async (req: AuthRequest, res) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rawMonth = String(req.query['month'] ?? defaultMonth);
  const monthKey = monthKeyRegex.test(rawMonth) ? rawMonth : defaultMonth;
  try {
    const data = await getBudgetWorkspace(req.kalingaUser!.id, monthKey);
    res.json(data);
  } catch (error) {
    console.error('Error on GET /api/v1/budget/workspace:', error);
    res.status(500).json({ error: 'Unable to load budget workspace.' });
  }
});

app.post('/api/v1/budget/salary/estimate', requireAuth, async (req: AuthRequest, res) => {
  const parsed = salarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid salary and deduction amounts.' });
    return;
  }
  try {
    const rules = await getActiveDeductionRules();
    const estimate = calculateDeductionBreakdown(
      parsed.data.grossMonthlySalary,
      parsed.data.otherMonthlyDeductions,
      rules,
    );
    res.json({ estimate, rules });
  } catch (error) {
    console.error('Error on POST /api/v1/budget/salary/estimate:', error);
    res.status(500).json({ error: 'Unable to estimate take-home pay.' });
  }
});

app.put('/api/v1/budget/salary', requireAuth, async (req: AuthRequest, res) => {
  const parsed = salarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid salary profile inputs.' });
    return;
  }
  try {
    const salary = await upsertSalaryProfile(req.kalingaUser!.id, {
      grossMonthlySalary: parsed.data.grossMonthlySalary,
      payFrequency: parsed.data.payFrequency,
      nextPayday: parsed.data.nextPayday ?? null,
      otherMonthlyDeductions: parsed.data.otherMonthlyDeductions,
    });
    res.json({ salary });
  } catch (error) {
    console.error('Error on PUT /api/v1/budget/salary:', error);
    res.status(500).json({ error: 'Unable to save salary profile.' });
  }
});

app.post('/api/v1/budgets', requireAuth, async (req: AuthRequest, res) => {
  const parsed = budgetAllocSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid category, month, and budget amount.' });
    return;
  }
  try {
    const budget = await upsertHouseholdBudget(req.kalingaUser!.id, {
      categoryId: parsed.data.categoryId,
      monthKey: parsed.data.monthKey,
      allocatedAmount: parsed.data.allocatedAmount,
      notes: parsed.data.notes ?? null,
    });
    res.status(201).json({ budget });
  } catch (error) {
    console.error('Error on POST /api/v1/budgets:', error);
    res.status(500).json({ error: 'Unable to save budget allocation.' });
  }
});

app.delete('/api/v1/budgets/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid budget id.' });
    return;
  }
  try {
    const deleted = await deleteHouseholdBudget(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Budget not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/budgets/:id:', error);
    res.status(500).json({ error: 'Unable to delete budget.' });
  }
});

app.post('/api/v1/budget-transactions', requireAuth, async (req: AuthRequest, res) => {
  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid transaction details.' });
    return;
  }
  try {
    const transaction = await createBudgetTransaction(req.kalingaUser!.id, parsed.data);
    res.status(201).json({ transaction });
  } catch (error) {
    console.error('Error on POST /api/v1/budget-transactions:', error);
    res.status(500).json({ error: 'Unable to record transaction.' });
  }
});

app.delete('/api/v1/budget-transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid transaction id.' });
    return;
  }
  try {
    const deleted = await deleteBudgetTransaction(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/budget-transactions/:id:', error);
    res.status(500).json({ error: 'Unable to delete transaction.' });
  }
});

app.post('/api/v1/budget/bills', requireAuth, async (req: AuthRequest, res) => {
  const parsed = recurringBillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid recurring bill details.' });
    return;
  }
  try {
    const bill = await createRecurringBill(req.kalingaUser!.id, parsed.data);
    res.status(201).json({ bill });
  } catch (error) {
    console.error('Error on POST /api/v1/budget/bills:', error);
    res.status(500).json({ error: 'Unable to save recurring bill.' });
  }
});

app.patch('/api/v1/budget/bills/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : null;
  if (!Number.isInteger(id) || id <= 0 || isActive === null) {
    res.status(400).json({ error: 'Invalid bill update request.' });
    return;
  }
  try {
    const bill = await toggleRecurringBill(req.kalingaUser!.id, id, isActive);
    if (!bill) {
      res.status(404).json({ error: 'Recurring bill not found.' });
      return;
    }
    res.json({ bill });
  } catch (error) {
    console.error('Error on PATCH /api/v1/budget/bills/:id:', error);
    res.status(500).json({ error: 'Unable to update recurring bill.' });
  }
});

app.delete('/api/v1/budget/bills/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid bill id.' });
    return;
  }
  try {
    const deleted = await deleteRecurringBill(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Recurring bill not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/budget/bills/:id:', error);
    res.status(500).json({ error: 'Unable to delete recurring bill.' });
  }
});

app.post('/api/v1/budget/goals', requireAuth, async (req: AuthRequest, res) => {
  const parsed = savingsGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid savings goal details.' });
    return;
  }
  try {
    const goal = await createSavingsGoal(req.kalingaUser!.id, {
      title: parsed.data.title,
      targetAmount: parsed.data.targetAmount,
      currentAmount: parsed.data.currentAmount,
      targetDate: parsed.data.targetDate ?? null,
    });
    res.status(201).json({ goal });
  } catch (error) {
    console.error('Error on POST /api/v1/budget/goals:', error);
    res.status(500).json({ error: 'Unable to save savings goal.' });
  }
});

app.patch('/api/v1/budget/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const currentAmount = Number(req.body?.currentAmount);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(currentAmount) || currentAmount < 0) {
    res.status(400).json({ error: 'Please provide a valid saved amount.' });
    return;
  }
  try {
    const goal = await updateSavingsGoalAmount(req.kalingaUser!.id, id, currentAmount);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    res.json({ goal });
  } catch (error) {
    console.error('Error on PATCH /api/v1/budget/goals/:id:', error);
    res.status(500).json({ error: 'Unable to update savings goal.' });
  }
});

app.delete('/api/v1/budget/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid goal id.' });
    return;
  }
  try {
    const deleted = await deleteSavingsGoal(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/budget/goals/:id:', error);
    res.status(500).json({ error: 'Unable to delete savings goal.' });
  }
});

// PRESYO TRACKER ENDPOINTS (Public catalog & verified prices; protected submissions & moderation)
app.get('/api/v1/commodities', async (req, res) => {
  try {
    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const commodities = await listCommodities({ categorySlug, search });
    res.json({ commodities });
  } catch (error) {
    console.error('Error on GET /api/v1/commodities:', error);
    res.status(500).json({ error: 'Unable to load commodity directory.' });
  }
});

app.get('/api/v1/prices', async (req, res) => {
  try {
    const commodityId = req.query['commodityId'] ? Number(req.query['commodityId']) : undefined;
    const city = typeof req.query['city'] === 'string' ? req.query['city'] : undefined;
    const search = typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const prices = await listVerifiedPrices({
      commodityId: commodityId && Number.isInteger(commodityId) && commodityId > 0 ? commodityId : undefined,
      city,
      search,
    });
    res.json({ prices });
  } catch (error) {
    console.error('Error on GET /api/v1/prices:', error);
    res.status(500).json({ error: 'Unable to load verified prices.' });
  }
});

app.get('/api/v1/prices/:commodityId/history', async (req, res) => {
  const commodityId = Number(req.params['commodityId']);
  if (!Number.isInteger(commodityId) || commodityId <= 0) {
    res.status(400).json({ error: 'Invalid commodity id.' });
    return;
  }
  try {
    const history = await getCommodityPriceHistory(commodityId);
    res.json({ history });
  } catch (error) {
    console.error('Error on GET /api/v1/prices/:commodityId/history:', error);
    res.status(500).json({ error: 'Unable to load price history.' });
  }
});

app.get('/api/v1/price-submissions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const submissions = await listUserPriceSubmissions(req.kalingaUser!.id);
    res.json({ submissions });
  } catch (error) {
    console.error('Error on GET /api/v1/price-submissions:', error);
    res.status(500).json({ error: 'Unable to load your price submissions.' });
  }
});

app.post('/api/v1/price-submissions', requireAuth, async (req: AuthRequest, res) => {
  const parsed = priceSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required price observation fields.' });
    return;
  }
  try {
    const submission = await createPriceSubmission(req.kalingaUser!.id, {
      ...parsed.data,
      notes: parsed.data.notes ?? null,
    });
    res.status(201).json({ submission });
  } catch (error) {
    console.error('Error on POST /api/v1/price-submissions:', error);
    res.status(500).json({ error: 'Unable to submit price observation.' });
  }
});

app.get(
  '/api/v1/moderation/price-submissions',
  requireAuth,
  requireRoles('moderator', 'administrator'),
  async (req: AuthRequest, res) => {
    try {
      const rawStatus = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const validStatuses = ['pending', 'under_review', 'verified', 'rejected'] as const;
      const status = validStatuses.includes(rawStatus as (typeof validStatuses)[number])
        ? (rawStatus as (typeof validStatuses)[number])
        : undefined;
      const submissions = await listModerationPriceQueue(status);
      res.json({ submissions });
    } catch (error) {
      console.error('Error on GET /api/v1/moderation/price-submissions:', error);
      res.status(500).json({ error: 'Unable to load moderation submissions.' });
    }
  },
);

app.post(
  '/api/v1/moderation/price-submissions/:id/review',
  requireAuth,
  requireRoles('moderator', 'administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = priceReviewSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid review request.' });
      return;
    }
    try {
      const reviewed = await reviewPriceSubmission(
        req.kalingaUser!.id,
        id,
        parsed.data.decision,
        parsed.data.reviewNotes ?? null,
      );
      if (!reviewed) {
        res.status(404).json({ error: 'Price submission not found.' });
        return;
      }
      res.json({ submission: reviewed });
    } catch (error) {
      console.error('Error on POST /api/v1/moderation/price-submissions/:id/review:', error);
      res.status(500).json({ error: 'Unable to review submission.' });
    }
  },
);

// COMMUTE SURVIVAL ENDPOINTS (Owner-scoped routes & history; moderated disruptions)
app.get('/api/v1/commute/routes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const routes = await listUserSavedRoutes(req.kalingaUser!.id);
    res.json({ routes });
  } catch (error) {
    console.error('Error on GET /api/v1/commute/routes:', error);
    res.status(500).json({ error: 'Unable to load saved routes.' });
  }
});

app.post('/api/v1/commute/routes', requireAuth, async (req: AuthRequest, res) => {
  const parsed = savedRouteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid route details.' });
    return;
  }
  try {
    const route = await createSavedRoute(req.kalingaUser!.id, parsed.data);
    res.status(201).json({ route });
  } catch (error) {
    console.error('Error on POST /api/v1/commute/routes:', error);
    res.status(500).json({ error: 'Unable to save route.' });
  }
});

app.patch('/api/v1/commute/routes/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  const isFavorite = typeof req.body?.isFavorite === 'boolean' ? req.body.isFavorite : null;
  if (!Number.isInteger(id) || id <= 0 || isFavorite === null) {
    res.status(400).json({ error: 'Invalid route update.' });
    return;
  }
  try {
    const route = await toggleSavedRouteFavorite(req.kalingaUser!.id, id, isFavorite);
    if (!route) {
      res.status(404).json({ error: 'Saved route not found.' });
      return;
    }
    res.json({ route });
  } catch (error) {
    console.error('Error on PATCH /api/v1/commute/routes/:id:', error);
    res.status(500).json({ error: 'Unable to update route.' });
  }
});

app.delete('/api/v1/commute/routes/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid route id.' });
    return;
  }
  try {
    const deleted = await deleteSavedRoute(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Saved route not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/commute/routes/:id:', error);
    res.status(500).json({ error: 'Unable to delete route.' });
  }
});

app.get('/api/v1/commute/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await listUserCommuteExpenses(req.kalingaUser!.id);
    res.json(data);
  } catch (error) {
    console.error('Error on GET /api/v1/commute/history:', error);
    res.status(500).json({ error: 'Unable to load commute expense history.' });
  }
});

app.post('/api/v1/commute/history', requireAuth, async (req: AuthRequest, res) => {
  const parsed = commuteExpenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter valid trip expense details.' });
    return;
  }
  try {
    const expense = await createCommuteExpense(req.kalingaUser!.id, {
      routeId: parsed.data.routeId ?? null,
      modeId: parsed.data.modeId,
      tripDate: parsed.data.tripDate,
      tripsCount: parsed.data.tripsCount,
      farePerTrip: parsed.data.farePerTrip,
      notes: parsed.data.notes ?? null,
    });
    res.status(201).json({ expense });
  } catch (error) {
    console.error('Error on POST /api/v1/commute/history:', error);
    res.status(500).json({ error: 'Unable to log commute expense.' });
  }
});

app.delete('/api/v1/commute/history/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid expense id.' });
    return;
  }
  try {
    const deleted = await deleteCommuteExpense(req.kalingaUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Expense entry not found.' });
      return;
    }
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Error on DELETE /api/v1/commute/history/:id:', error);
    res.status(500).json({ error: 'Unable to delete expense entry.' });
  }
});

app.get('/api/v1/commute/disruptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const disruptions = await listTransportDisruptionsForUser(req.kalingaUser!.id);
    res.json({ disruptions });
  } catch (error) {
    console.error('Error on GET /api/v1/commute/disruptions:', error);
    res.status(500).json({ error: 'Unable to load transport disruptions.' });
  }
});

app.post('/api/v1/commute/disruptions', requireAuth, async (req: AuthRequest, res) => {
  const parsed = disruptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete disruption title, area, and description.' });
    return;
  }
  try {
    const disruption = await createTransportDisruption(req.kalingaUser!.id, {
      modeId: parsed.data.modeId ?? null,
      title: parsed.data.title,
      areaLabel: parsed.data.areaLabel,
      description: parsed.data.description,
    });
    res.status(201).json({ disruption });
  } catch (error) {
    console.error('Error on POST /api/v1/commute/disruptions:', error);
    res.status(500).json({ error: 'Unable to submit disruption report.' });
  }
});

// BANTAY BAYAN ENDPOINTS (Public alerts & verified reports; authenticated submissions; moderated workflow)
app.get('/api/v1/community/alerts', async (_req, res) => {
  try {
    const alerts = await listPublicCommunityAlerts();
    res.json({ alerts });
  } catch (error) {
    console.error('Error on GET /api/v1/community/alerts:', error);
    res.status(500).json({ error: 'Unable to load emergency alerts.' });
  }
});

app.get('/api/v1/community/public-reports', async (req, res) => {
  try {
    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const reports = await listPublicVerifiedReports(categorySlug || undefined);
    res.json({ reports });
  } catch (error) {
    console.error('Error on GET /api/v1/community/public-reports:', error);
    res.status(500).json({ error: 'Unable to load verified reports.' });
  }
});

app.get('/api/v1/community/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const categorySlug = typeof req.query['category'] === 'string' ? req.query['category'] : undefined;
    const reports = await listCommunityReportsForUser(req.kalingaUser!.id, categorySlug || undefined);
    res.json({ reports });
  } catch (error) {
    console.error('Error on GET /api/v1/community/reports:', error);
    res.status(500).json({ error: 'Unable to load community reports.' });
  }
});

app.post('/api/v1/community/reports', requireAuth, async (req: AuthRequest, res) => {
  const parsed = communityReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required incident report fields.' });
    return;
  }
  try {
    const report = await createCommunityReport(req.kalingaUser!.id, {
      ...parsed.data,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
    });
    res.status(201).json({ report });
  } catch (error) {
    console.error('Error on POST /api/v1/community/reports:', error);
    res.status(500).json({ error: 'Unable to submit community report.' });
  }
});

app.get(
  '/api/v1/moderation/reports',
  requireAuth,
  requireRoles('moderator', 'administrator'),
  async (req: AuthRequest, res) => {
    try {
      const rawStatus = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
      const validStatuses = ['pending', 'under_review', 'verified', 'rejected', 'archived'] as const;
      const status = validStatuses.includes(rawStatus as (typeof validStatuses)[number])
        ? (rawStatus as (typeof validStatuses)[number])
        : undefined;
      const reports = await listModerationReportsQueue(status);
      res.json({ reports });
    } catch (error) {
      console.error('Error on GET /api/v1/moderation/reports:', error);
      res.status(500).json({ error: 'Unable to load report moderation queue.' });
    }
  },
);

app.post(
  '/api/v1/moderation/reports/:id/review',
  requireAuth,
  requireRoles('moderator', 'administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = reportReviewSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid report review request.' });
      return;
    }
    try {
      const reviewed = await reviewCommunityReport(
        req.kalingaUser!.id,
        id,
        parsed.data.decision,
        parsed.data.reviewNotes ?? null,
      );
      if (!reviewed) {
        res.status(404).json({ error: 'Community report not found.' });
        return;
      }
      res.json({ report: reviewed });
    } catch (error) {
      console.error('Error on POST /api/v1/moderation/reports/:id/review:', error);
      res.status(500).json({ error: 'Unable to review community report.' });
    }
  },
);

app.post(
  '/api/v1/admin/alerts',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const parsed = emergencyAlertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required emergency alert fields.' });
      return;
    }
    try {
      const alert = await createEmergencyAlert(req.kalingaUser!.id, {
        ...parsed.data,
        sourceUrl: parsed.data.sourceUrl ?? null,
      });
      res.status(201).json({ alert });
    } catch (error) {
      console.error('Error on POST /api/v1/admin/alerts:', error);
      res.status(500).json({ error: 'Unable to publish emergency alert.' });
    }
  },
);

// AYUDA AT SERBISYO FINDER ENDPOINTS (Public agencies & published programs; owner-scoped bookmarks; admin CRUD)
app.get('/api/v1/agencies', async (req, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'].slice(0, 120) : undefined;
    const agencies = await listGovernmentAgencies(search);
    res.json({ agencies });
  } catch (error) {
    console.error('Error on GET /api/v1/agencies:', error);
    res.status(500).json({ error: 'Unable to load government agencies directory.' });
  }
});

app.get('/api/v1/assistance-programs', async (req, res) => {
  try {
    const rawAgencyId = req.query['agencyId'] ? Number(req.query['agencyId']) : undefined;
    const agencyId = rawAgencyId && Number.isInteger(rawAgencyId) && rawAgencyId > 0 ? rawAgencyId : undefined;
    const search = typeof req.query['search'] === 'string' ? req.query['search'].slice(0, 120) : undefined;
    const programs = await listPublishedPrograms({ agencyId, search });
    res.json({ programs });
  } catch (error) {
    console.error('Error on GET /api/v1/assistance-programs:', error);
    res.status(500).json({ error: 'Unable to load assistance programs.' });
  }
});

app.get('/api/v1/assistance-programs/:id', async (req, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid program id.' });
    return;
  }
  try {
    const program = await getPublishedProgramById(id);
    if (!program) {
      res.status(404).json({ error: 'Published assistance program not found.' });
      return;
    }
    res.json({ program });
  } catch (error) {
    console.error('Error on GET /api/v1/assistance-programs/:id:', error);
    res.status(500).json({ error: 'Unable to load assistance program details.' });
  }
});

app.get('/api/v1/saved-programs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const programs = await listUserSavedPrograms(req.kalingaUser!.id);
    res.json({ programs });
  } catch (error) {
    console.error('Error on GET /api/v1/saved-programs:', error);
    res.status(500).json({ error: 'Unable to load saved programs.' });
  }
});

app.post('/api/v1/saved-programs', requireAuth, async (req: AuthRequest, res) => {
  const parsed = savedProgramSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select a valid assistance program.' });
    return;
  }
  try {
    const program = await saveProgramForUser(req.kalingaUser!.id, parsed.data.programId);
    if (!program) {
      res.status(404).json({ error: 'Published assistance program not found.' });
      return;
    }
    res.status(201).json({ program });
  } catch (error) {
    console.error('Error on POST /api/v1/saved-programs:', error);
    res.status(500).json({ error: 'Unable to save program.' });
  }
});

app.delete('/api/v1/saved-programs/:programId', requireAuth, async (req: AuthRequest, res) => {
  const programId = Number(req.params['programId']);
  if (!Number.isInteger(programId) || programId <= 0) {
    res.status(400).json({ error: 'Invalid program id.' });
    return;
  }
  try {
    const deleted = await removeSavedProgramForUser(req.kalingaUser!.id, programId);
    if (!deleted) {
      res.status(404).json({ error: 'Saved program not found.' });
      return;
    }
    res.json({ deletedProgramId: deleted.programId });
  } catch (error) {
    console.error('Error on DELETE /api/v1/saved-programs/:programId:', error);
    res.status(500).json({ error: 'Unable to remove saved program.' });
  }
});

app.get(
  '/api/v1/admin/assistance-programs',
  requireAuth,
  requireRoles('administrator'),
  async (_req: AuthRequest, res) => {
    try {
      const programs = await listAllProgramsAdmin();
      res.json({ programs });
    } catch (error) {
      console.error('Error on GET /api/v1/admin/assistance-programs:', error);
      res.status(500).json({ error: 'Unable to load assistance programs.' });
    }
  },
);

app.post(
  '/api/v1/admin/assistance-programs',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const parsed = assistanceProgramSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please complete all required assistance program fields with a valid http/https official source URL.',
      });
      return;
    }
    try {
      const program = await createAssistanceProgramAdmin(req.kalingaUser!.id, {
        ...parsed.data,
        deadlineNote: parsed.data.deadlineNote ?? null,
      });
      if (!program) {
        res.status(404).json({ error: 'Selected government agency not found.' });
        return;
      }
      res.status(201).json({ program });
    } catch (error) {
      console.error('Error on POST /api/v1/admin/assistance-programs:', error);
      res.status(500).json({ error: 'Unable to create assistance program.' });
    }
  },
);

app.patch(
  '/api/v1/admin/assistance-programs/:id',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = assistanceProgramUpdateSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid assistance program update payload.' });
      return;
    }
    try {
      const result = await updateAssistanceProgramAdmin(req.kalingaUser!.id, id, parsed.data);
      if ('error' in result) {
        if (result.error === 'agency_not_found') {
          res.status(404).json({ error: 'Selected government agency not found.' });
          return;
        }
        res.status(404).json({ error: 'Assistance program not found.' });
        return;
      }
      res.json({ program: result.program });
    } catch (error) {
      console.error('Error on PATCH /api/v1/admin/assistance-programs/:id:', error);
      res.status(500).json({ error: 'Unable to update assistance program.' });
    }
  },
);

app.delete(
  '/api/v1/admin/assistance-programs/:id',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid program id.' });
      return;
    }
    try {
      const deleted = await deleteAssistanceProgramAdmin(req.kalingaUser!.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Assistance program not found.' });
        return;
      }
      res.json({ deletedId: deleted.id });
    } catch (error) {
      console.error('Error on DELETE /api/v1/admin/assistance-programs/:id:', error);
      res.status(500).json({ error: 'Unable to delete assistance program.' });
    }
  },
);

// ROLE-PROTECTED MODERATOR & ADMIN ENDPOINTS (Backend-enforced RBAC)
app.get(
  '/api/v1/moderation/queue',
  requireAuth,
  requireRoles('moderator', 'administrator'),
  async (_req: AuthRequest, res) => {
    try {
      const overview = await getAdminSystemOverview();
      res.json({
        pendingPriceSubmissions: overview.pendingPriceSubmissions,
        pendingCommunityReports: overview.pendingCommunityReports,
      });
    } catch (error) {
      console.error('Error on GET /api/v1/moderation/queue:', error);
      res.status(500).json({ error: 'Unable to load moderation queue.' });
    }
  },
);

app.get(
  '/api/v1/admin/overview',
  requireAuth,
  requireRoles('administrator'),
  async (_req: AuthRequest, res) => {
    try {
      const overview = await getEnrichedAdminOverview();
      res.json(overview);
    } catch (error) {
      console.error('Error on GET /api/v1/admin/overview:', error);
      res.status(500).json({ error: 'Unable to load administrative overview.' });
    }
  },
);

app.get(
  '/api/v1/admin/users',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    try {
      const search = typeof req.query['search'] === 'string' ? req.query['search'].slice(0, 120) : undefined;
      const users = await listUsersWithRolesAdmin(search);
      res.json({ users });
    } catch (error) {
      console.error('Error on GET /api/v1/admin/users:', error);
      res.status(500).json({ error: 'Unable to load user directory.' });
    }
  },
);

app.put(
  '/api/v1/admin/users/:id/roles',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const parsed = adminUserRolesSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Please provide at least one valid role.' });
      return;
    }
    try {
      const result = await updateUserRolesAdmin(req.kalingaUser!.id, id, parsed.data.roles);
      if ('error' in result) {
        if (result.error === 'self_demote') {
          res.status(400).json({ error: 'You cannot remove your own administrator role.' });
          return;
        }
        if (result.error === 'user_not_found') {
          res.status(404).json({ error: 'User account not found.' });
          return;
        }
        res.status(400).json({ error: 'Invalid role selection.' });
        return;
      }
      res.json({ roles: result.roles });
    } catch (error) {
      console.error('Error on PUT /api/v1/admin/users/:id/roles:', error);
      res.status(500).json({ error: 'Unable to update user roles.' });
    }
  },
);

app.patch(
  '/api/v1/admin/users/:id/status',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : null;
    if (!Number.isInteger(id) || id <= 0 || isActive === null) {
      res.status(400).json({ error: 'Invalid user status update.' });
      return;
    }
    try {
      const result = await setUserActiveStatusAdmin(req.kalingaUser!.id, id, isActive);
      if ('error' in result) {
        if (result.error === 'self_deactivate') {
          res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
          return;
        }
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      res.json({ user: result.user });
    } catch (error) {
      console.error('Error on PATCH /api/v1/admin/users/:id/status:', error);
      res.status(500).json({ error: 'Unable to update user account status.' });
    }
  },
);

app.get(
  '/api/v1/admin/alerts',
  requireAuth,
  requireRoles('administrator'),
  async (_req: AuthRequest, res) => {
    try {
      const alerts = await listAllAlertsAdmin();
      res.json({ alerts });
    } catch (error) {
      console.error('Error on GET /api/v1/admin/alerts:', error);
      res.status(500).json({ error: 'Unable to load emergency alerts.' });
    }
  },
);

app.patch(
  '/api/v1/admin/alerts/:id/status',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : null;
    if (!Number.isInteger(id) || id <= 0 || isActive === null) {
      res.status(400).json({ error: 'Invalid alert status update.' });
      return;
    }
    try {
      const alert = await setEmergencyAlertActiveAdmin(req.kalingaUser!.id, id, isActive);
      if (!alert) {
        res.status(404).json({ error: 'Emergency alert not found.' });
        return;
      }
      res.json({ alert });
    } catch (error) {
      console.error('Error on PATCH /api/v1/admin/alerts/:id/status:', error);
      res.status(500).json({ error: 'Unable to update emergency alert status.' });
    }
  },
);

app.get(
  '/api/v1/admin/audit-logs',
  requireAuth,
  requireRoles('administrator'),
  async (req: AuthRequest, res) => {
    try {
      const limitParam = Number(req.query['limit'] ?? 60);
      const search = typeof req.query['search'] === 'string' ? req.query['search'].slice(0, 120) : undefined;
      const logs = await listAuditLogsAdmin({
        limit: Number.isFinite(limitParam) ? limitParam : 60,
        search,
      });
      res.json({ logs });
    } catch (error) {
      console.error('Error on GET /api/v1/admin/audit-logs:', error);
      res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  },
);

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// JSON error handler for malformed request bodies and unexpected API errors
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request payload.' });
    return;
  }
  console.error('Unhandled API error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Unexpected server error.' });
  }
});

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KALINGA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KALINGA server:', err);
  process.exit(1);
});
