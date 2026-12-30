export interface RoleInfo {
  id: number;
  slug: string;
  name: string;
  description?: string;
}

export interface UserProfile {
  phone: string | null;
  region: string | null;
  province: string | null;
  cityMunicipality: string | null;
  barangay: string | null;
  preferredCommuteDays: number;
  notificationsEnabled: boolean;
}

export interface KalingaUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  profile: UserProfile | null;
  roles: RoleInfo[];
  permissions: string[];
}

export interface GovernmentAgency {
  id: number;
  acronym: string;
  name: string;
  mandate: string;
  officialWebsite: string;
  hotline: string | null;
  lastVerifiedAt: string;
}

export interface EmergencyContact {
  id: number;
  name: string;
  agency: string;
  scope: string;
  contactNumber: string;
  officialUrl: string | null;
  lastVerifiedAt: string;
}

export interface CommodityCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface TransportMode {
  id: number;
  slug: string;
  name: string;
  description: string;
  fareNote: string;
}

export interface IncidentCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  defaultSeverity: string;
}

export interface EmergencyAlert {
  id: number;
  title: string;
  summary: string;
  affectedArea: string;
  severity: string;
  officialSource: string;
  sourceUrl: string | null;
  publishedAt: string;
}

export interface PublishedProgram {
  id: number;
  title: string;
  summary: string;
  eligibility: string;
  requirements: string;
  applicationInstructions: string;
  officialSourceUrl: string;
  deadlineNote: string | null;
  lastVerifiedAt: string;
  agencyAcronym: string;
  agencyName: string;
}

export interface AssistanceProgramItem extends PublishedProgram {
  agencyId: number;
  agencyWebsite: string;
  agencyHotline: string | null;
  publicationStatus?: 'draft' | 'published' | 'archived';
  savedAt?: string;
}

export interface PublicOverviewData {
  agencies: GovernmentAgency[];
  emergencyContacts: EmergencyContact[];
  commodityCategories: CommodityCategory[];
  transportModes: TransportMode[];
  incidentCategories: IncidentCategory[];
  activeAlerts: EmergencyAlert[];
  publishedPrograms: PublishedProgram[];
  stats: {
    agenciesCount: number;
    commodityCategoriesCount: number;
    transportModesCount: number;
    incidentCategoriesCount: number;
    activeAlertsCount: number;
    publishedProgramsCount: number;
    verifiedPricesCount: number;
  };
}

export interface BudgetCategory {
  id: number;
  slug: string;
  name: string;
  type: 'income' | 'expense' | 'savings';
  description: string | null;
}

export interface ActivityLogItem {
  id: number;
  action: string;
  entityType: string;
  createdAt: string;
}

export interface ProfileCompleteness {
  completedFields: number;
  totalFields: number;
  percentage: number;
  missingFields: string[];
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  category: string;
  isRead: boolean;
  createdAt: string;
}

export interface CitizenDashboardData {
  user: {
    id: number;
    displayName: string;
    email: string;
    roles: RoleInfo[];
  };
  counts: {
    savedRoutes: number;
    unreadNotifications: number;
    priceSubmissions: number;
    communityReports: number;
    savedPrograms: number;
  };
  profileCompleteness: ProfileCompleteness;
  recentNotifications: NotificationItem[];
  recentActivity: ActivityLogItem[];
  budgetCategories: BudgetCategory[];
}

export interface CommuteCalcResult {
  farePerTrip: number;
  dailyTrips: number;
  commuteDays: number;
  dailyExpense: number;
  monthlyEstimate: number;
  disclaimer: string;
}

export interface AdminOverviewData {
  usersCount: number;
  roles: RoleInfo[];
  pendingPriceSubmissions: number;
  pendingCommunityReports: number;
  activeAlertsCount?: number;
  publishedProgramsCount?: number;
}

export interface AdminUserItem {
  id: number;
  email: string;
  displayName: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: RoleInfo[];
}

export interface AdminAuditLogItem {
  id: number;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: string | null;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
}

export interface AdminAlertItem extends EmergencyAlert {
  categoryId: number;
  categoryName: string;
  isActive: boolean;
}

export interface DeductionRule {
  id: number;
  agency: string;
  name: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  ratePercent: string | null;
  minSalary: string | null;
  maxSalary: string | null;
  employeeShareNote: string;
  officialSourceUrl: string;
  isActive: boolean;
}

export interface ComputedDeduction {
  ruleId: number;
  agency: string;
  name: string;
  effectiveFrom: string;
  ratePercent: number;
  baseUsed: number;
  estimatedAmount: number;
  note: string;
  officialSourceUrl: string;
}

export interface SalaryEstimateData {
  profile: {
    grossMonthlySalary: number;
    payFrequency: 'monthly' | 'semi_monthly' | 'bi_weekly' | 'weekly';
    nextPayday: string | null;
    otherMonthlyDeductions: number;
    daysUntilPayday: number | null;
    updatedAt: string;
  } | null;
  rules: DeductionRule[];
  estimate: {
    grossMonthlySalary: number;
    otherMonthlyDeductions: number;
    statutoryDeductions: ComputedDeduction[];
    statutoryTotal: number;
    totalDeductions: number;
    estimatedNetPay: number;
    disclaimer: string;
  };
}

export interface HouseholdBudgetItem {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryType: 'income' | 'expense' | 'savings';
  monthKey: string;
  allocatedAmount: number;
  actualSpent: number;
  notes: string | null;
}

export interface BudgetTransactionItem {
  id: number;
  categoryId: number;
  categoryName: string;
  type: 'income' | 'expense' | 'savings';
  amount: number;
  description: string;
  transactionDate: string;
  createdAt: string;
}

export interface RecurringBillItem {
  id: number;
  categoryId: number;
  categoryName: string;
  title: string;
  amount: number;
  dueDay: number;
  isActive: boolean;
}

export interface SavingsGoalItem {
  id: number;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  progressPercent: number;
}

export interface BudgetWorkspaceData {
  monthKey: string;
  categories: BudgetCategory[];
  salary: SalaryEstimateData;
  budgets: HouseholdBudgetItem[];
  transactions: BudgetTransactionItem[];
  recurringBills: RecurringBillItem[];
  savingsGoals: SavingsGoalItem[];
  summary: {
    totalIncome: number;
    totalExpense: number;
    totalSavings: number;
    netCashFlow: number;
    totalBudgeted: number;
    totalRecurringBills: number;
    expenseBreakdown: Array<{ categoryId: number; name: string; amount: number }>;
  };
}

export interface CommodityCatalogItem {
  id: number;
  slug: string;
  name: string;
  standardUnit: string;
  description: string | null;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  verifiedCount: number;
  latestVerifiedPrice: number | null;
  latestObservedOn: string | null;
}

export interface VerifiedPriceItem {
  id: number;
  commodityId: number;
  commodityName: string;
  categoryName: string;
  establishmentId: number;
  establishmentName: string;
  cityMunicipality: string;
  price: number;
  unit: string;
  observedOn: string;
  sourceType: 'official' | 'community' | 'sample';
  verificationStatus: string;
  lastVerifiedAt: string | null;
}

export interface PriceHistoryPoint {
  id: number;
  price: number;
  unit: string;
  observedOn: string;
  establishmentName: string;
  cityMunicipality: string;
  sourceType: string;
  verificationStatus: string;
  lastVerifiedAt: string | null;
}

export interface PriceSubmissionItem {
  id: number;
  commodityId: number;
  commodityName: string;
  establishmentName: string;
  cityMunicipality: string;
  price: number;
  unit: string;
  observedOn: string;
  notes: string | null;
  status: 'pending' | 'under_review' | 'verified' | 'rejected' | 'archived';
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface SavedRouteItem {
  id: number;
  modeId: number;
  modeName: string;
  modeSlug: string;
  name: string;
  originLabel: string;
  destinationLabel: string;
  farePerTrip: number;
  dailyTrips: number;
  commuteDaysPerMonth: number;
  isFavorite: boolean;
  dailyCost: number;
  monthlyEstimate: number;
  createdAt: string;
}

export interface CommuteExpenseItem {
  id: number;
  routeId: number | null;
  modeId: number;
  modeName: string;
  tripDate: string;
  tripsCount: number;
  farePerTrip: number;
  totalCost: number;
  notes: string | null;
  createdAt: string;
}

export interface TransportDisruptionItem {
  id: number;
  reportedByUserId: number;
  modeId: number | null;
  modeName: string | null;
  title: string;
  areaLabel: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface CommunityReportItem {
  id: number;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  title: string;
  description: string;
  approximateArea: string;
  cityMunicipality: string;
  latitude: number | null;
  longitude: number | null;
  status: 'pending' | 'under_review' | 'verified' | 'rejected' | 'archived';
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  isOwn?: boolean;
}




