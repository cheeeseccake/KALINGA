import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ExternalLink, Trash2, Calendar, Plus } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { BudgetWorkspaceData } from '../types/kalinga.ts';

interface SahodBudgetPanelProps {
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type TabId = 'overview' | 'salary' | 'budgets' | 'transactions' | 'bills' | 'goals';

const php = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
});

function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const SahodBudgetPanel: React.FC<SahodBudgetPanelProps> = ({ onToast }) => {
  const [tab, setTab] = useState<TabId>('overview');
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [data, setData] = useState<BudgetWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Salary form state
  const [grossSalary, setGrossSalary] = useState('');
  const [payFrequency, setPayFrequency] = useState<'monthly' | 'semi_monthly' | 'bi_weekly' | 'weekly'>('semi_monthly');
  const [nextPayday, setNextPayday] = useState('');
  const [otherDeductions, setOtherDeductions] = useState('0');
  const [savingSalary, setSavingSalary] = useState(false);

  // Budget form state
  const [budgetCategoryId, setBudgetCategoryId] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetNotes, setBudgetNotes] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  // Transaction form state
  const [txType, setTxType] = useState<'income' | 'expense' | 'savings'>('expense');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDescription, setTxDescription] = useState('');
  const [txDate, setTxDate] = useState(getTodayIso());
  const [txSearch, setTxSearch] = useState('');
  const [savingTx, setSavingTx] = useState(false);

  // Bill form state
  const [billTitle, setBillTitle] = useState('');
  const [billCategoryId, setBillCategoryId] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDay, setBillDueDay] = useState('15');
  const [savingBill, setSavingBill] = useState(false);

  // Savings goal form state
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalEditMap, setGoalEditMap] = useState<Record<number, string>>({});

  const loadWorkspace = useCallback(async (targetMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/v1/budget/workspace?month=${encodeURIComponent(targetMonth)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not load budget workspace.');
      setData(body);

      if (body.salary?.profile) {
        setGrossSalary(String(body.salary.profile.grossMonthlySalary));
        setPayFrequency(body.salary.profile.payFrequency);
        setNextPayday(body.salary.profile.nextPayday || '');
        setOtherDeductions(String(body.salary.profile.otherMonthlyDeductions));
      }

      const expenseCat = body.categories?.find((c: { type: string }) => c.type === 'expense');
      if (expenseCat) {
        setBudgetCategoryId((prev) => prev || String(expenseCat.id));
        setTxCategoryId((prev) => prev || String(expenseCat.id));
        setBillCategoryId((prev) => prev || String(expenseCat.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Sahod & Budget data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace(monthKey);
  }, [monthKey, loadWorkspace]);

  const categoriesForTx = useMemo(
    () => (data?.categories ?? []).filter((c) => c.type === txType),
    [data, txType],
  );

  useEffect(() => {
    if (categoriesForTx.length > 0 && !categoriesForTx.some((c) => String(c.id) === txCategoryId)) {
      setTxCategoryId(String(categoriesForTx[0].id));
    }
  }, [categoriesForTx, txCategoryId]);

  const expenseCategories = useMemo(
    () => (data?.categories ?? []).filter((c) => c.type === 'expense'),
    [data],
  );

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    const list = data?.transactions ?? [];
    if (!q) return list;
    return list.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.categoryName.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q),
    );
  }, [data, txSearch]);

  const handleSaveSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    const gross = Number(grossSalary);
    const other = Number(otherDeductions || '0');
    if (!Number.isFinite(gross) || gross < 0 || !Number.isFinite(other) || other < 0) {
      onToast('error', 'Enter valid non-negative salary and deduction amounts.');
      return;
    }
    setSavingSalary(true);
    try {
      const res = await authFetch('/api/v1/budget/salary', {
        method: 'PUT',
        body: JSON.stringify({
          grossMonthlySalary: gross,
          payFrequency,
          nextPayday: nextPayday || null,
          otherMonthlyDeductions: other,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save salary profile.');
      await loadWorkspace(monthKey);
      onToast('success', 'Private salary profile and deduction estimate updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingSalary(false);
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const catId = Number(budgetCategoryId);
    const amt = Number(budgetAmount);
    if (!catId || !Number.isFinite(amt) || amt < 0) {
      onToast('error', 'Select a category and enter a valid allocation amount.');
      return;
    }
    setSavingBudget(true);
    try {
      const res = await authFetch('/api/v1/budgets', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: catId,
          monthKey,
          allocatedAmount: amt,
          notes: budgetNotes.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save budget.');
      setBudgetAmount('');
      setBudgetNotes('');
      await loadWorkspace(monthKey);
      onToast('success', 'Monthly budget allocation saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleDeleteBudget = async (id: number) => {
    const res = await authFetch(`/api/v1/budgets/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', 'Budget allocation removed.');
    } else {
      onToast('error', 'Unable to remove budget allocation.');
    }
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txAmount);
    const catId = Number(txCategoryId);
    if (!catId || !Number.isFinite(amt) || amt <= 0 || !txDescription.trim()) {
      onToast('error', 'Fill in category, description, and an amount greater than 0.');
      return;
    }
    setSavingTx(true);
    try {
      const res = await authFetch('/api/v1/budget-transactions', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: catId,
          type: txType,
          amount: amt,
          description: txDescription.trim(),
          transactionDate: txDate,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not record transaction.');
      setTxAmount('');
      setTxDescription('');
      await loadWorkspace(monthKey);
      onToast('success', 'Transaction recorded privately.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTransaction = async (id: number) => {
    const res = await authFetch(`/api/v1/budget-transactions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', 'Transaction removed.');
    } else {
      onToast('error', 'Unable to remove transaction.');
    }
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(billAmount);
    const due = Number(billDueDay);
    const catId = Number(billCategoryId);
    if (!billTitle.trim() || !catId || !Number.isFinite(amt) || amt <= 0 || !Number.isInteger(due) || due < 1 || due > 31) {
      onToast('error', 'Enter a valid bill title, category, amount, and due day (1–31).');
      return;
    }
    setSavingBill(true);
    try {
      const res = await authFetch('/api/v1/budget/bills', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: catId,
          title: billTitle.trim(),
          amount: amt,
          dueDay: due,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not add recurring bill.');
      setBillTitle('');
      setBillAmount('');
      await loadWorkspace(monthKey);
      onToast('success', 'Recurring bill saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingBill(false);
    }
  };

  const handleToggleBill = async (id: number, current: boolean) => {
    const res = await authFetch(`/api/v1/budget/bills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !current }),
    });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', !current ? 'Bill resumed.' : 'Bill paused.');
    }
  };

  const handleDeleteBill = async (id: number) => {
    const res = await authFetch(`/api/v1/budget/bills/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', 'Recurring bill removed.');
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget);
    const current = Number(goalCurrent || '0');
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0 || !Number.isFinite(current) || current < 0) {
      onToast('error', 'Enter valid savings goal details.');
      return;
    }
    setSavingGoal(true);
    try {
      const res = await authFetch('/api/v1/budget/goals', {
        method: 'POST',
        body: JSON.stringify({
          title: goalTitle.trim(),
          targetAmount: target,
          currentAmount: current,
          targetDate: goalTargetDate || null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save goal.');
      setGoalTitle('');
      setGoalTarget('');
      setGoalCurrent('0');
      setGoalTargetDate('');
      await loadWorkspace(monthKey);
      onToast('success', 'Savings goal created.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleUpdateGoal = async (id: number) => {
    const amt = Number(goalEditMap[id]);
    if (!Number.isFinite(amt) || amt < 0) {
      onToast('error', 'Enter a valid saved amount.');
      return;
    }
    const res = await authFetch(`/api/v1/budget/goals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ currentAmount: amt }),
    });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', 'Savings progress updated.');
    }
  };

  const handleDeleteGoal = async (id: number) => {
    const res = await authFetch(`/api/v1/budget/goals/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadWorkspace(monthKey);
      onToast('success', 'Savings goal removed.');
    }
  };

  const paydayLabel = useMemo(() => {
    const days = data?.salary?.profile?.daysUntilPayday;
    if (days === null || days === undefined) return 'Not set';
    if (days === 0) return 'Today';
    if (days < 0) return `${Math.abs(days)}d ago`;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header & Month Selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172033]">Sahod & Budget Manager</h1>
          <p className="mt-1 text-sm text-slate-600">
            Strictly private to your account. All amounts are stored with PostgreSQL DECIMAL precision.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-500" />
          <label htmlFor="budget-month" className="text-xs font-medium text-slate-600">
            Month
          </label>
          <input
            id="budget-month"
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-[#172033] focus:border-[#2563EB] focus:outline-none"
          />
        </div>
      </div>

      {/* Segmented Navigation */}
      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {[
          { id: 'overview', label: 'Analytics' },
          { id: 'salary', label: 'Salary Calculator' },
          { id: 'budgets', label: 'Budgets' },
          { id: 'transactions', label: 'Transactions' },
          { id: 'bills', label: 'Recurring Bills' },
          { id: 'goals', label: 'Savings Goals' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as TabId)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === item.id ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
      )}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          {/* OVERVIEW & ANALYTICS */}
          {tab === 'overview' && data && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Est. take-home pay</p>
                  <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#173B70]">
                    {php.format(data.salary.estimate.estimatedNetPay)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Monthly reference</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Logged income</p>
                  <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#16A34A]">
                    {php.format(data.summary.totalIncome)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{monthKey}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Logged expenses</p>
                  <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#172033]">
                    {php.format(data.summary.totalExpense)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Budgeted: {php.format(data.summary.totalBudgeted)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Net cash flow</p>
                  <p className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${data.summary.netCashFlow < 0 ? 'text-[#DC2626]' : 'text-[#173B70]'}`}>
                    {php.format(data.summary.netCashFlow)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Saved: {php.format(data.summary.totalSavings)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Payday countdown</p>
                  <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-[#173B70]">
                    {paydayLabel}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{data.salary.profile?.nextPayday || 'Set in Salary tab'}</p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-12">
                <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                  <h2 className="font-display text-base font-semibold text-[#172033]">
                    Expense Breakdown ({monthKey})
                  </h2>
                  {data.summary.expenseBreakdown.length === 0 ? (
                    <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-[#F7F9FC] p-10 text-center">
                      <p className="text-sm font-medium text-[#172033]">No expenses logged for {monthKey}</p>
                      <button
                        type="button"
                        onClick={() => setTab('transactions')}
                        className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#173B70] px-4 text-xs font-semibold text-white hover:bg-[#102A52]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Log first transaction
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={data.summary.expenseBreakdown}
                          layout="vertical"
                          margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: '#172033' }} />
                          <Tooltip
                            formatter={(val) => php.format(Number(val ?? 0))}
                            contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                          />
                          <Bar dataKey="amount" fill="#173B70" radius={[0, 4, 4, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                  <h2 className="font-display text-base font-semibold text-[#172033]">Monthly Recurring Bills</h2>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                    Total active: {php.format(data.summary.totalRecurringBills)}
                  </p>
                  {data.recurringBills.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">No recurring bills added yet.</p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {data.recurringBills.slice(0, 6).map((b) => (
                        <li key={b.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                          <div className="min-w-0">
                            <p className={`truncate font-medium ${b.isActive ? 'text-[#172033]' : 'text-slate-400 line-through'}`}>
                              {b.title}
                            </p>
                            <p className="text-xs text-slate-500">Due day {b.dueDay}</p>
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#172033]">
                            {php.format(b.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* SALARY CALCULATOR */}
          {tab === 'salary' && data && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
                <h2 className="font-display text-lg font-semibold text-[#172033]">Monthly Salary & Deduction Estimator</h2>
                <p className="mt-1 text-sm text-slate-600">{data.salary.estimate.disclaimer}</p>

                <form onSubmit={handleSaveSalary} className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="gross-salary" className="text-sm font-medium text-[#172033]">
                      Gross monthly salary (PHP)
                    </label>
                    <input
                      id="gross-salary"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={grossSalary}
                      onChange={(e) => setGrossSalary(e.target.value)}
                      placeholder="e.g. 25000"
                      className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="pay-freq" className="text-sm font-medium text-[#172033]">
                      Pay frequency
                    </label>
                    <select
                      id="pay-freq"
                      value={payFrequency}
                      onChange={(e) => setPayFrequency(e.target.value as typeof payFrequency)}
                      className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                    >
                      <option value="semi_monthly">Semi-monthly</option>
                      <option value="monthly">Monthly</option>
                      <option value="bi_weekly">Bi-weekly</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="next-payday" className="text-sm font-medium text-[#172033]">
                      Next payday
                    </label>
                    <input
                      id="next-payday"
                      type="date"
                      value={nextPayday}
                      onChange={(e) => setNextPayday(e.target.value)}
                      className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="other-deductions" className="text-sm font-medium text-[#172033]">
                      Other monthly deductions
                    </label>
                    <input
                      id="other-deductions"
                      type="number"
                      min="0"
                      step="0.01"
                      value={otherDeductions}
                      onChange={(e) => setOtherDeductions(e.target.value)}
                      placeholder="Tax, loans, etc."
                      className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSalary}
                      className="inline-flex h-11 items-center rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                    >
                      {savingSalary ? 'Saving...' : 'Save & Recalculate'}
                    </button>
                  </div>
                </form>

                {/* Deduction Breakdown Table */}
                <div className="mt-8 border-t border-slate-200 pt-6">
                  <div className="grid gap-4 sm:grid-cols-3 mb-6">
                    <div>
                      <p className="text-xs text-slate-500">Gross monthly salary</p>
                      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#172033]">
                        {php.format(data.salary.estimate.grossMonthlySalary)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Total estimated deductions</p>
                      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#DC2626]">
                        {php.format(data.salary.estimate.totalDeductions)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Estimated monthly take-home</p>
                      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#173B70]">
                        {php.format(data.salary.estimate.estimatedNetPay)}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Rule</th>
                          <th className="px-4 py-2.5">Effective</th>
                          <th className="px-4 py-2.5 text-right">Rate</th>
                          <th className="px-4 py-2.5 text-right">Estimated share</th>
                          <th className="px-4 py-2.5 text-right">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.salary.estimate.statutoryDeductions.map((d) => (
                          <tr key={d.ruleId}>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#172033]">{d.agency}</p>
                              <p className="text-xs text-slate-500">{d.note}</p>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-500">{d.effectiveFrom}</td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                              {d.ratePercent.toFixed(2)}%
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[#172033]">
                              {php.format(d.estimatedAmount)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <a
                                href={d.officialSourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                              >
                                Official
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BUDGETS */}
          {tab === 'budgets' && data && (
            <div className="space-y-6">
              <form onSubmit={handleSaveBudget} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="budget-cat" className="text-xs font-medium text-slate-600">Category</label>
                  <select
                    id="budget-cat"
                    value={budgetCategoryId}
                    onChange={(e) => setBudgetCategoryId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  >
                    {expenseCategories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="budget-amt" className="text-xs font-medium text-slate-600">Monthly allocation (PHP)</label>
                  <input
                    id="budget-amt"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="budget-notes" className="text-xs font-medium text-slate-600">Notes (optional)</label>
                  <input
                    id="budget-notes"
                    type="text"
                    value={budgetNotes}
                    onChange={(e) => setBudgetNotes(e.target.value)}
                    placeholder="e.g. Palengke + rice"
                    className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingBudget}
                    className="h-10 w-full rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                  >
                    {savingBudget ? 'Saving...' : 'Set Budget'}
                  </button>
                </div>
              </form>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {data.budgets.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No budgets set for {monthKey} yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-5 py-3">Category</th>
                          <th className="px-5 py-3 text-right">Budgeted</th>
                          <th className="px-5 py-3 text-right">Spent</th>
                          <th className="px-5 py-3 text-right">Remaining</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.budgets.map((b) => {
                          const remaining = b.allocatedAmount - b.actualSpent;
                          return (
                            <tr key={b.id}>
                              <td className="px-5 py-3.5">
                                <p className="font-semibold text-[#172033]">{b.categoryName}</p>
                                {b.notes && <p className="text-xs text-slate-500">{b.notes}</p>}
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono tabular-nums">{php.format(b.allocatedAmount)}</td>
                              <td className="px-5 py-3.5 text-right font-mono tabular-nums">{php.format(b.actualSpent)}</td>
                              <td className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums ${remaining < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                                {php.format(remaining)}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBudget(b.id)}
                                  aria-label="Delete budget"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TRANSACTIONS */}
          {tab === 'transactions' && data && (
            <div className="space-y-6">
              <form onSubmit={handleAddTransaction} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-6">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tx-type" className="text-xs font-medium text-slate-600">Type</label>
                  <select
                    id="tx-type"
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as typeof txType)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                    <option value="savings">Savings</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tx-cat" className="text-xs font-medium text-slate-600">Category</label>
                  <select
                    id="tx-cat"
                    value={txCategoryId}
                    onChange={(e) => setTxCategoryId(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  >
                    {categoriesForTx.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tx-amount" className="text-xs font-medium text-slate-600">Amount (PHP)</label>
                  <input
                    id="tx-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tx-date" className="text-xs font-medium text-slate-600">Date</label>
                  <input
                    id="tx-date"
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tx-desc" className="text-xs font-medium text-slate-600">Description</label>
                  <input
                    id="tx-desc"
                    type="text"
                    required
                    value={txDescription}
                    onChange={(e) => setTxDescription(e.target.value)}
                    placeholder="e.g. Rice 5kg"
                    className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingTx}
                    className="h-10 w-full rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                  >
                    {savingTx ? 'Saving...' : 'Add Entry'}
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                  <h3 className="font-display text-sm font-semibold text-[#172033]">
                    Transactions ({monthKey})
                  </h3>
                  <input
                    type="search"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Filter entries..."
                    className="h-9 rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                  />
                </div>

                {filteredTransactions.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No transactions match this month or search.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="px-5 py-2.5">Date</th>
                          <th className="px-5 py-2.5">Description</th>
                          <th className="px-5 py-2.5">Category</th>
                          <th className="px-5 py-2.5 text-right">Amount</th>
                          <th className="px-5 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTransactions.map((t) => (
                          <tr key={t.id}>
                            <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500">{t.transactionDate}</td>
                            <td className="px-5 py-3 font-medium text-[#172033]">{t.description}</td>
                            <td className="px-5 py-3 text-xs text-slate-600">{t.categoryName} · <span className="capitalize">{t.type}</span></td>
                            <td className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${t.type === 'income' ? 'text-[#16A34A]' : 'text-[#172033]'}`}>
                              {t.type === 'income' ? '+' : '-'}{php.format(t.amount)}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteTransaction(t.id)}
                                aria-label="Delete transaction"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RECURRING BILLS */}
          {tab === 'bills' && data && (
            <div className="space-y-6">
              <form onSubmit={handleAddBill} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  required
                  placeholder="Bill name (e.g. Meralco)"
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <select
                  value={billCategoryId}
                  onChange={(e) => setBillCategoryId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="Amount (PHP)"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  placeholder="Due day (1-31)"
                  value={billDueDay}
                  onChange={(e) => setBillDueDay(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingBill}
                  className="h-10 rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                >
                  {savingBill ? 'Saving...' : 'Add Bill'}
                </button>
              </form>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {data.recurringBills.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No recurring bills recorded yet.</p>
                ) : (
                  data.recurringBills.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                      <div>
                        <p className={`text-sm font-semibold ${b.isActive ? 'text-[#172033]' : 'text-slate-400 line-through'}`}>
                          {b.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {b.categoryName} · Due day {b.dueDay} · {b.isActive ? 'Active' : 'Paused'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                          {php.format(b.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleBill(b.id, b.isActive)}
                          className="h-8 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {b.isActive ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBill(b.id)}
                          aria-label="Delete bill"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SAVINGS GOALS */}
          {tab === 'goals' && data && (
            <div className="space-y-6">
              <form onSubmit={handleAddGoal} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  required
                  placeholder="Goal title (e.g. Emergency Fund)"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  placeholder="Target amount (PHP)"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Saved so far"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
                <input
                  type="date"
                  value={goalTargetDate}
                  onChange={(e) => setGoalTargetDate(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="h-10 rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                >
                  {savingGoal ? 'Saving...' : 'Create Goal'}
                </button>
              </form>

              <div className="grid gap-4 md:grid-cols-2">
                {data.savingsGoals.length === 0 ? (
                  <p className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    No savings goals created yet.
                  </p>
                ) : (
                  data.savingsGoals.map((g) => (
                    <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-base font-semibold text-[#172033]">{g.title}</h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {php.format(g.currentAmount)} of {php.format(g.targetAmount)}
                            {g.targetDate ? ` · Target ${g.targetDate}` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                          {g.progressPercent}%
                        </span>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#173B70]" style={{ width: `${g.progressPercent}%` }} />
                      </div>
                      <div className="mt-4 flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={goalEditMap[g.id] ?? String(g.currentAmount)}
                          onChange={(e) => setGoalEditMap((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          aria-label={`Update saved amount for ${g.title}`}
                          className="h-8 flex-1 rounded-md border border-slate-300 px-2.5 font-mono text-xs tabular-nums focus:border-[#2563EB] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateGoal(g.id)}
                          className="h-8 rounded-md border border-slate-200 px-3 text-xs font-semibold text-[#173B70] hover:bg-slate-50"
                        >
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(g.id)}
                          aria-label="Delete savings goal"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
