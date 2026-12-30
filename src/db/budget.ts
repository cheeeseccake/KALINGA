import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  budgetCategories,
  budgetTransactions,
  deductionRules,
  householdBudgets,
  recurringBills,
  salaryProfiles,
  savingsGoals,
} from './schema.ts';

function toMoney(val: string | number | null | undefined): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
}

export async function getActiveDeductionRules() {
  try {
    return await db
      .select()
      .from(deductionRules)
      .where(eq(deductionRules.isActive, true))
      .orderBy(asc(deductionRules.agency), desc(deductionRules.effectiveFrom));
  } catch (error) {
    console.error('Failed to load deduction rules:', error);
    throw new Error('Unable to load statutory deduction rules.', { cause: error });
  }
}

export function calculateDeductionBreakdown(
  grossMonthlySalary: number,
  otherMonthlyDeductions: number,
  rules: Array<{
    id: number;
    agency: string;
    name: string;
    effectiveFrom: string;
    ratePercent: string | null;
    minSalary: string | null;
    maxSalary: string | null;
    employeeShareNote: string;
    officialSourceUrl: string;
  }>,
) {
  const gross = Math.max(0, toMoney(grossMonthlySalary));
  const other = Math.max(0, toMoney(otherMonthlyDeductions));

  const deductions = rules.map((rule) => {
    const rate = toMoney(rule.ratePercent);
    const minSal = rule.minSalary !== null ? toMoney(rule.minSalary) : 0;
    const maxSal = rule.maxSalary !== null ? toMoney(rule.maxSalary) : null;

    let base = gross;
    if (gross === 0) {
      base = 0;
    } else {
      if (minSal > 0 && base < minSal) base = minSal;
      if (maxSal !== null && maxSal > 0 && base > maxSal) base = maxSal;
    }

    const amount = toMoney((base * rate) / 100);
    return {
      ruleId: rule.id,
      agency: rule.agency,
      name: rule.name,
      effectiveFrom: rule.effectiveFrom,
      ratePercent: rate,
      baseUsed: base,
      estimatedAmount: amount,
      note: rule.employeeShareNote,
      officialSourceUrl: rule.officialSourceUrl,
    };
  });

  const statutoryTotal = toMoney(deductions.reduce((sum, d) => sum + d.estimatedAmount, 0));
  const totalDeductions = toMoney(statutoryTotal + other);
  const estimatedNetPay = toMoney(Math.max(0, gross - totalDeductions));

  return {
    grossMonthlySalary: gross,
    otherMonthlyDeductions: other,
    statutoryDeductions: deductions,
    statutoryTotal,
    totalDeductions,
    estimatedNetPay,
    disclaimer:
      'Estimates only based on dated reference rules in KALINGA. Verify actual deductions against current official SSS, PhilHealth, Pag-IBIG, and BIR contribution schedules.',
  };
}

export async function getSalaryProfileWithEstimates(userId: number) {
  try {
    const [profileRows, rules] = await Promise.all([
      db.select().from(salaryProfiles).where(eq(salaryProfiles.userId, userId)).limit(1),
      getActiveDeductionRules(),
    ]);

    const profile = profileRows[0] ?? null;
    const gross = profile ? toMoney(profile.grossMonthlySalary) : 0;
    const other = profile ? toMoney(profile.otherMonthlyDeductions) : 0;
    const breakdown = calculateDeductionBreakdown(gross, other, rules);

    let daysUntilPayday: number | null = null;
    if (profile?.nextPayday) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const target = new Date(`${profile.nextPayday}T00:00:00`);
      if (!Number.isNaN(target.getTime())) {
        daysUntilPayday = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      }
    }

    return {
      profile: profile
        ? {
            grossMonthlySalary: toMoney(profile.grossMonthlySalary),
            payFrequency: profile.payFrequency,
            nextPayday: profile.nextPayday,
            otherMonthlyDeductions: toMoney(profile.otherMonthlyDeductions),
            daysUntilPayday,
            updatedAt: profile.updatedAt,
          }
        : null,
      rules,
      estimate: breakdown,
    };
  } catch (error) {
    console.error('Failed to load salary profile:', error);
    throw new Error('Unable to load salary profile.', { cause: error });
  }
}

export async function upsertSalaryProfile(
  userId: number,
  data: {
    grossMonthlySalary: number;
    payFrequency: 'monthly' | 'semi_monthly' | 'bi_weekly' | 'weekly';
    nextPayday: string | null;
    otherMonthlyDeductions: number;
  },
) {
  try {
    await db
      .insert(salaryProfiles)
      .values({
        userId,
        grossMonthlySalary: data.grossMonthlySalary.toFixed(2),
        payFrequency: data.payFrequency,
        nextPayday: data.nextPayday,
        otherMonthlyDeductions: data.otherMonthlyDeductions.toFixed(2),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: salaryProfiles.userId,
        set: {
          grossMonthlySalary: data.grossMonthlySalary.toFixed(2),
          payFrequency: data.payFrequency,
          nextPayday: data.nextPayday,
          otherMonthlyDeductions: data.otherMonthlyDeductions.toFixed(2),
          updatedAt: new Date(),
        },
      });
    return await getSalaryProfileWithEstimates(userId);
  } catch (error) {
    console.error('Failed to save salary profile:', error);
    throw new Error('Unable to save salary profile.', { cause: error });
  }
}

export async function getBudgetWorkspace(userId: number, monthKey: string) {
  try {
    const [categories, budgets, transactions, bills, goals, salaryData] = await Promise.all([
      db.select().from(budgetCategories).orderBy(asc(budgetCategories.type), asc(budgetCategories.name)),
      db
        .select({
          id: householdBudgets.id,
          categoryId: householdBudgets.categoryId,
          categoryName: budgetCategories.name,
          categoryType: budgetCategories.type,
          monthKey: householdBudgets.monthKey,
          allocatedAmount: householdBudgets.allocatedAmount,
          notes: householdBudgets.notes,
        })
        .from(householdBudgets)
        .innerJoin(budgetCategories, eq(householdBudgets.categoryId, budgetCategories.id))
        .where(and(eq(householdBudgets.userId, userId), eq(householdBudgets.monthKey, monthKey)))
        .orderBy(asc(budgetCategories.name)),
      db
        .select({
          id: budgetTransactions.id,
          categoryId: budgetTransactions.categoryId,
          categoryName: budgetCategories.name,
          type: budgetTransactions.type,
          amount: budgetTransactions.amount,
          description: budgetTransactions.description,
          transactionDate: budgetTransactions.transactionDate,
          createdAt: budgetTransactions.createdAt,
        })
        .from(budgetTransactions)
        .innerJoin(budgetCategories, eq(budgetTransactions.categoryId, budgetCategories.id))
        .where(eq(budgetTransactions.userId, userId))
        .orderBy(desc(budgetTransactions.transactionDate), desc(budgetTransactions.id))
        .limit(200),
      db
        .select({
          id: recurringBills.id,
          categoryId: recurringBills.categoryId,
          categoryName: budgetCategories.name,
          title: recurringBills.title,
          amount: recurringBills.amount,
          dueDay: recurringBills.dueDay,
          isActive: recurringBills.isActive,
        })
        .from(recurringBills)
        .innerJoin(budgetCategories, eq(recurringBills.categoryId, budgetCategories.id))
        .where(eq(recurringBills.userId, userId))
        .orderBy(asc(recurringBills.dueDay), asc(recurringBills.title)),
      db
        .select()
        .from(savingsGoals)
        .where(eq(savingsGoals.userId, userId))
        .orderBy(desc(savingsGoals.updatedAt)),
      getSalaryProfileWithEstimates(userId),
    ]);

    const monthTransactions = transactions.filter((t) => t.transactionDate.startsWith(monthKey));

    let totalIncome = 0;
    let totalExpense = 0;
    let totalSavings = 0;
    const spentByCategory = new Map<number, { categoryId: number; name: string; amount: number }>();

    for (const tx of monthTransactions) {
      const amt = toMoney(tx.amount);
      if (tx.type === 'income') totalIncome += amt;
      else if (tx.type === 'savings') totalSavings += amt;
      else {
        totalExpense += amt;
        const existing = spentByCategory.get(tx.categoryId);
        if (existing) existing.amount = toMoney(existing.amount + amt);
        else spentByCategory.set(tx.categoryId, { categoryId: tx.categoryId, name: tx.categoryName, amount: amt });
      }
    }

    const totalBudgeted = toMoney(budgets.reduce((sum, b) => sum + toMoney(b.allocatedAmount), 0));
    const totalRecurringBills = toMoney(
      bills.filter((b) => b.isActive).reduce((sum, b) => sum + toMoney(b.amount), 0),
    );
    const expenseBreakdown = Array.from(spentByCategory.values()).sort((a, b) => b.amount - a.amount);

    return {
      monthKey,
      categories,
      salary: salaryData,
      budgets: budgets.map((b) => ({
        ...b,
        allocatedAmount: toMoney(b.allocatedAmount),
        actualSpent: toMoney(spentByCategory.get(b.categoryId)?.amount ?? 0),
      })),
      transactions: monthTransactions.map((t) => ({
        ...t,
        amount: toMoney(t.amount),
      })),
      recurringBills: bills.map((b) => ({
        ...b,
        amount: toMoney(b.amount),
      })),
      savingsGoals: goals.map((g) => ({
        id: g.id,
        title: g.title,
        targetAmount: toMoney(g.targetAmount),
        currentAmount: toMoney(g.currentAmount),
        targetDate: g.targetDate,
        progressPercent:
          toMoney(g.targetAmount) > 0
            ? Math.min(100, Math.round((toMoney(g.currentAmount) / toMoney(g.targetAmount)) * 100))
            : 0,
      })),
      summary: {
        totalIncome: toMoney(totalIncome),
        totalExpense: toMoney(totalExpense),
        totalSavings: toMoney(totalSavings),
        netCashFlow: toMoney(totalIncome - totalExpense - totalSavings),
        totalBudgeted,
        totalRecurringBills,
        expenseBreakdown,
      },
    };
  } catch (error) {
    console.error('Failed to load budget workspace:', error);
    throw new Error('Unable to load budget data right now.', { cause: error });
  }
}

export async function upsertHouseholdBudget(
  userId: number,
  data: { categoryId: number; monthKey: string; allocatedAmount: number; notes: string | null },
) {
  try {
    const [row] = await db
      .insert(householdBudgets)
      .values({
        userId,
        categoryId: data.categoryId,
        monthKey: data.monthKey,
        allocatedAmount: data.allocatedAmount.toFixed(2),
        notes: data.notes,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [householdBudgets.userId, householdBudgets.categoryId, householdBudgets.monthKey],
        set: {
          allocatedAmount: data.allocatedAmount.toFixed(2),
          notes: data.notes,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Failed to upsert budget:', error);
    throw new Error('Unable to save budget allocation.', { cause: error });
  }
}

export async function deleteHouseholdBudget(userId: number, id: number) {
  const [deleted] = await db
    .delete(householdBudgets)
    .where(and(eq(householdBudgets.id, id), eq(householdBudgets.userId, userId)))
    .returning({ id: householdBudgets.id });
  return deleted ?? null;
}

export async function createBudgetTransaction(
  userId: number,
  data: {
    categoryId: number;
    type: 'income' | 'expense' | 'savings';
    amount: number;
    description: string;
    transactionDate: string;
  },
) {
  const [row] = await db
    .insert(budgetTransactions)
    .values({
      userId,
      categoryId: data.categoryId,
      type: data.type,
      amount: data.amount.toFixed(2),
      description: data.description,
      transactionDate: data.transactionDate,
    })
    .returning();
  return row;
}

export async function deleteBudgetTransaction(userId: number, id: number) {
  const [deleted] = await db
    .delete(budgetTransactions)
    .where(and(eq(budgetTransactions.id, id), eq(budgetTransactions.userId, userId)))
    .returning({ id: budgetTransactions.id });
  return deleted ?? null;
}

export async function createRecurringBill(
  userId: number,
  data: { categoryId: number; title: string; amount: number; dueDay: number },
) {
  const [row] = await db
    .insert(recurringBills)
    .values({
      userId,
      categoryId: data.categoryId,
      title: data.title,
      amount: data.amount.toFixed(2),
      dueDay: data.dueDay,
      isActive: true,
    })
    .returning();
  return row;
}

export async function toggleRecurringBill(userId: number, id: number, isActive: boolean) {
  const [updated] = await db
    .update(recurringBills)
    .set({ isActive })
    .where(and(eq(recurringBills.id, id), eq(recurringBills.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function deleteRecurringBill(userId: number, id: number) {
  const [deleted] = await db
    .delete(recurringBills)
    .where(and(eq(recurringBills.id, id), eq(recurringBills.userId, userId)))
    .returning({ id: recurringBills.id });
  return deleted ?? null;
}

export async function createSavingsGoal(
  userId: number,
  data: { title: string; targetAmount: number; currentAmount: number; targetDate: string | null },
) {
  const [row] = await db
    .insert(savingsGoals)
    .values({
      userId,
      title: data.title,
      targetAmount: data.targetAmount.toFixed(2),
      currentAmount: data.currentAmount.toFixed(2),
      targetDate: data.targetDate,
      updatedAt: new Date(),
    })
    .returning();
  return row;
}

export async function updateSavingsGoalAmount(userId: number, id: number, currentAmount: number) {
  const [updated] = await db
    .update(savingsGoals)
    .set({ currentAmount: currentAmount.toFixed(2), updatedAt: new Date() })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning();
  return updated ?? null;
}

export async function deleteSavingsGoal(userId: number, id: number) {
  const [deleted] = await db
    .delete(savingsGoals)
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning({ id: savingsGoals.id });
  return deleted ?? null;
}
