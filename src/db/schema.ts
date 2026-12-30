import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Enums
export const budgetCategoryTypeEnum = pgEnum('budget_category_type', ['income', 'expense', 'savings']);
export const payFrequencyEnum = pgEnum('pay_frequency', ['monthly', 'semi_monthly', 'bi_weekly', 'weekly']);
export const verificationStatusEnum = pgEnum('verification_status', [
  'pending',
  'under_review',
  'verified',
  'rejected',
  'archived',
]);
export const priceSourceTypeEnum = pgEnum('price_source_type', ['official', 'community', 'sample']);
export const alertSeverityEnum = pgEnum('alert_severity', ['advisory', 'watch', 'warning', 'critical']);
export const publicationStatusEnum = pgEnum('publication_status', ['draft', 'published', 'archived']);

// 1. Authentication & RBAC
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    photoUrl: text('photo_url'),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('users_uid_idx').on(table.uid), uniqueIndex('users_email_idx').on(table.email)],
);

export const userProfiles = pgTable('user_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  phone: text('phone'),
  region: text('region'),
  province: text('province'),
  cityMunicipality: text('city_municipality'),
  barangay: text('barangay'),
  preferredCommuteDays: integer('preferred_commute_days').notNull().default(22),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  module: text('module').notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const roleUser = pgTable(
  'role_user',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleId] })],
);

export const permissionRole = pgTable(
  'permission_role',
  {
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: integer('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })],
);

// 2. Financial Management (Private per user, DECIMAL precision)
export const budgetCategories = pgTable('budget_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  type: budgetCategoryTypeEnum('type').notNull(),
  description: text('description'),
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const deductionRules = pgTable(
  'deduction_rules',
  {
    id: serial('id').primaryKey(),
    agency: text('agency').notNull(),
    name: text('name').notNull(),
    effectiveFrom: text('effective_from').notNull(),
    effectiveTo: text('effective_to'),
    ratePercent: numeric('rate_percent', { precision: 6, scale: 4 }),
    minSalary: numeric('min_salary', { precision: 12, scale: 2 }),
    maxSalary: numeric('max_salary', { precision: 12, scale: 2 }),
    employeeShareNote: text('employee_share_note').notNull(),
    officialSourceUrl: text('official_source_url').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('deduction_rules_agency_idx').on(table.agency)],
);

export const salaryProfiles = pgTable('salary_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  grossMonthlySalary: numeric('gross_monthly_salary', { precision: 12, scale: 2 }).notNull().default('0.00'),
  payFrequency: payFrequencyEnum('pay_frequency').notNull().default('semi_monthly'),
  nextPayday: text('next_payday'),
  otherMonthlyDeductions: numeric('other_monthly_deductions', { precision: 12, scale: 2 }).notNull().default('0.00'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const householdBudgets = pgTable(
  'household_budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => budgetCategories.id, { onDelete: 'restrict' }),
    monthKey: text('month_key').notNull(), // YYYY-MM
    allocatedAmount: numeric('allocated_amount', { precision: 12, scale: 2 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('household_budgets_user_cat_month_idx').on(table.userId, table.categoryId, table.monthKey),
  ],
);

export const budgetTransactions = pgTable(
  'budget_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => budgetCategories.id, { onDelete: 'restrict' }),
    type: budgetCategoryTypeEnum('type').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    description: text('description').notNull(),
    transactionDate: text('transaction_date').notNull(), // YYYY-MM-DD
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('budget_tx_user_date_idx').on(table.userId, table.transactionDate)],
);

export const recurringBills = pgTable('recurring_bills', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  categoryId: integer('category_id')
    .notNull()
    .references(() => budgetCategories.id, { onDelete: 'restrict' }),
  title: text('title').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  dueDay: integer('due_day').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const savingsGoals = pgTable('savings_goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  targetAmount: numeric('target_amount', { precision: 12, scale: 2 }).notNull(),
  currentAmount: numeric('current_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  targetDate: text('target_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 3. Commute Survival
export const transportModes = pgTable('transport_modes', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  fareNote: text('fare_note').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userSavedRoutes = pgTable(
  'user_saved_routes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    modeId: integer('mode_id')
      .notNull()
      .references(() => transportModes.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    originLabel: text('origin_label').notNull(),
    destinationLabel: text('destination_label').notNull(),
    farePerTrip: numeric('fare_per_trip', { precision: 10, scale: 2 }).notNull(),
    dailyTrips: integer('daily_trips').notNull().default(2),
    commuteDaysPerMonth: integer('commute_days_per_month').notNull().default(22),
    isFavorite: boolean('is_favorite').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('saved_routes_user_idx').on(table.userId)],
);

export const commuteExpenses = pgTable(
  'commute_expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    routeId: integer('route_id').references(() => userSavedRoutes.id, { onDelete: 'set null' }),
    modeId: integer('mode_id')
      .notNull()
      .references(() => transportModes.id, { onDelete: 'restrict' }),
    tripDate: text('trip_date').notNull(),
    tripsCount: integer('trips_count').notNull().default(2),
    farePerTrip: numeric('fare_per_trip', { precision: 10, scale: 2 }).notNull(),
    totalCost: numeric('total_cost', { precision: 10, scale: 2 }).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('commute_expenses_user_date_idx').on(table.userId, table.tripDate)],
);

export const transportDisruptions = pgTable(
  'transport_disruptions',
  {
    id: serial('id').primaryKey(),
    reportedByUserId: integer('reported_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    modeId: integer('mode_id').references(() => transportModes.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    areaLabel: text('area_label').notNull(),
    description: text('description').notNull(),
    status: verificationStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('transport_disruptions_status_idx').on(table.status)],
);

// 4. Presyo Tracker (Historical records preserved, zero fake current prices seeded)
export const commodityCategories = pgTable('commodity_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const commodities = pgTable('commodities', {
  id: serial('id').primaryKey(),
  categoryId: integer('category_id')
    .notNull()
    .references(() => commodityCategories.id, { onDelete: 'restrict' }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  standardUnit: text('standard_unit').notNull(),
  description: text('description'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const establishments = pgTable('establishments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  establishmentType: text('establishment_type').notNull(),
  cityMunicipality: text('city_municipality').notNull(),
  province: text('province').notNull(),
  region: text('region').notNull(),
  isVerified: boolean('is_verified').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const commodityPrices = pgTable(
  'commodity_prices',
  {
    id: serial('id').primaryKey(),
    commodityId: integer('commodity_id')
      .notNull()
      .references(() => commodities.id, { onDelete: 'restrict' }),
    establishmentId: integer('establishment_id')
      .notNull()
      .references(() => establishments.id, { onDelete: 'restrict' }),
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    unit: text('unit').notNull(),
    observedOn: text('observed_on').notNull(), // YYYY-MM-DD (never overwritten)
    sourceType: priceSourceTypeEnum('source_type').notNull().default('community'),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('pending'),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('commodity_prices_commodity_date_idx').on(table.commodityId, table.observedOn)],
);

export const priceSubmissions = pgTable(
  'price_submissions',
  {
    id: serial('id').primaryKey(),
    submittedByUserId: integer('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    commodityId: integer('commodity_id')
      .notNull()
      .references(() => commodities.id, { onDelete: 'restrict' }),
    establishmentName: text('establishment_name').notNull(),
    cityMunicipality: text('city_municipality').notNull(),
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    unit: text('unit').notNull(),
    observedOn: text('observed_on').notNull(),
    notes: text('notes'),
    status: verificationStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reviewNotes: text('review_notes'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('price_submissions_status_idx').on(table.status)],
);

// 5. Bantay Bayan (No fake alerts seeded; approximate areas only)
export const incidentCategories = pgTable('incident_categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  defaultSeverity: alertSeverityEnum('default_severity').notNull().default('advisory'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const communityReports = pgTable(
  'community_reports',
  {
    id: serial('id').primaryKey(),
    reporterUserId: integer('reporter_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => incidentCategories.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    approximateArea: text('approximate_area').notNull(),
    cityMunicipality: text('city_municipality').notNull(),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    status: verificationStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reviewNotes: text('review_notes'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('community_reports_status_idx').on(table.status)],
);

export const emergencyAlerts = pgTable(
  'emergency_alerts',
  {
    id: serial('id').primaryKey(),
    createdByUserId: integer('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => incidentCategories.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    affectedArea: text('affected_area').notNull(),
    severity: alertSeverityEnum('severity').notNull().default('advisory'),
    officialSource: text('official_source').notNull(),
    sourceUrl: text('source_url'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [index('emergency_alerts_active_idx').on(table.isActive, table.publishedAt)],
);

export const emergencyContacts = pgTable('emergency_contacts', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  agency: text('agency').notNull(),
  scope: text('scope').notNull(),
  contactNumber: text('contact_number').notNull(),
  officialUrl: text('official_url'),
  lastVerifiedAt: text('last_verified_at').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 6. Ayuda at Serbisyo Finder
export const governmentAgencies = pgTable('government_agencies', {
  id: serial('id').primaryKey(),
  acronym: text('acronym').notNull().unique(),
  name: text('name').notNull(),
  mandate: text('mandate').notNull(),
  officialWebsite: text('official_website').notNull(),
  hotline: text('hotline'),
  lastVerifiedAt: text('last_verified_at').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assistancePrograms = pgTable(
  'assistance_programs',
  {
    id: serial('id').primaryKey(),
    agencyId: integer('agency_id')
      .notNull()
      .references(() => governmentAgencies.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    eligibility: text('eligibility').notNull(),
    requirements: text('requirements').notNull(),
    applicationInstructions: text('application_instructions').notNull(),
    officialSourceUrl: text('official_source_url').notNull(),
    deadlineNote: text('deadline_note'),
    publicationStatus: publicationStatusEnum('publication_status').notNull().default('draft'),
    lastVerifiedAt: text('last_verified_at').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('assistance_programs_status_idx').on(table.publicationStatus)],
);

export const savedAssistancePrograms = pgTable(
  'saved_assistance_programs',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    programId: integer('program_id')
      .notNull()
      .references(() => assistancePrograms.id, { onDelete: 'cascade' }),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.programId] })],
);

// 7. System
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: text('metadata'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)],
);

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  description: text('description').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
