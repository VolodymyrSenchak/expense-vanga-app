import {Category} from '../models/category.model';
import {ExpectedExpensesModel} from '../models/expected-expenses.model';
import {CategoryTotal, PlanTotalsModel} from '../models/plan-totals.model';
import {resolveCategory} from './category.utils';
import {getCycleDates} from './cycle.utils';

/**
 * Totals of a plan for the salary cycle `today` is in.
 * One-off expenses on a day the cycle doesn't have (e.g. the 31st) are left out, as in the forecast.
 * Null when the salary day is not a valid day.
 */
export function getPlanTotals(
  {salaryDayOfMonth, weeklyExpenses, dailyExpenses, categories}:
    Pick<ExpectedExpensesModel, 'salaryDayOfMonth' | 'weeklyExpenses' | 'dailyExpenses' | 'categories'>,
  today: Date,
): PlanTotalsModel | null {
  if (!Number.isInteger(salaryDayOfMonth) || salaryDayOfMonth < 1 || salaryDayOfMonth > 31) return null;

  const dates = getCycleDates(salaryDayOfMonth, today);
  const weekly = dates.reduce((sum, date) => (
    sum + toAmount(weeklyExpenses.find(w => w.dayOfWeek === date.getDay())?.amount)
  ), 0);

  const days = new Set(dates.map(date => date.getDate()));
  const byCategory = new Map<string | null, CategoryTotal>();
  for (const expense of dailyExpenses.filter(e => days.has(e.dayOfMonth))) {
    const category: Category | null = resolveCategory(expense.category, categories ?? []);
    const key = category?.id ?? null;
    const amount = (byCategory.get(key)?.amount ?? 0) + toAmount(expense.amount);
    byCategory.set(key, {category, amount});
  }

  const totals = [...byCategory.values()];
  return {
    start: dates[0],
    end: dates[dates.length - 1],
    total: weekly + totals.reduce((sum, t) => sum + t.amount, 0),
    weekly,
    byCategory: totals.sort((a, b) => Number(!a.category) - Number(!b.category) || b.amount - a.amount),
  };
}

/** A cleared number field has no value while the user is typing. */
function toAmount(value: number | null | undefined): number {
  return Number(value) || 0;
}
