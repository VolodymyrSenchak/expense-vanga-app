import {MonthlyExpectedExpensesModel} from '../models/expected-expenses.model';
import {DATE_UTILS} from './date.utils';

/** One salary cycle and the plan it runs on. Both dates are inclusive. */
export interface CycleSpan {
  /** Month (YYYY-MM) the cycle starts in. */
  month: string;
  start: Date;
  end: Date;
  plan: MonthlyExpectedExpensesModel;
}

const toMonth = (year: number, monthIndex: number): string => {
  const date = new Date(year, monthIndex, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

/** Moves a YYYY-MM month by `amount` months. */
export const addMonths = (month: string, amount: number): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return toMonth(year, monthNumber - 1 + amount);
};

/**
 * Month (YYYY-MM) a plan saved on `today` belongs to: this month from the salary day on, otherwise the
 * previous one. Same rule as the API's getEffectiveMonth, but in local time, like the rest of the app.
 */
export const getEffectiveMonth = (salaryDayOfMonth: number, today: Date): string =>
  toMonth(today.getFullYear(), today.getMonth() - (today.getDate() >= salaryDayOfMonth ? 0 : 1));

/** Salary day in the given month; days 29 to 31 fall on the last day of shorter months. */
export const getCycleStart = (month: string, salaryDayOfMonth: number): Date => {
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  return new Date(year, monthNumber - 1, Math.min(salaryDayOfMonth, daysInMonth));
};

/** Earliest month a range can start in: before the salary day, the current cycle is the previous month's. */
export const getRangeStartMonth = (range: number, today: Date): string =>
  addMonths(toMonth(today.getFullYear(), today.getMonth()), -range);

/**
 * The last `range` salary cycles up to `today`, oldest first. Months without a saved plan use the latest
 * earlier one. Months before the first saved plan are left out, so there may be fewer cycles than asked for.
 */
export const getCycleSpans = (
  plans: MonthlyExpectedExpensesModel[],
  range: number,
  today: Date,
): CycleSpan[] => {
  const usable = plans
    .filter(p => /^\d{4}-\d{2}$/.test(p.effectiveMonth ?? '') && Number(p.payload?.salaryDayOfMonth) >= 1)
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth));
  const startIn = (month: string): {plan: MonthlyExpectedExpensesModel; start: Date} | null => {
    const plan = usable.filter(p => p.effectiveMonth <= month).at(-1);
    return plan ? {plan, start: getCycleStart(month, Number(plan.payload.salaryDayOfMonth))} : null;
  };

  const thisMonth = toMonth(today.getFullYear(), today.getMonth());
  const startThisMonth = startIn(thisMonth);
  const hasStarted = !!startThisMonth && !DATE_UTILS.isBefore(today, startThisMonth.start);
  const currentMonth = hasStarted ? thisMonth : addMonths(thisMonth, -1);

  const spans: CycleSpan[] = [];
  let end = today;
  for (let i = 0; i < range; i++) {
    const month = addMonths(currentMonth, -i);
    const cycle = startIn(month);
    if (!cycle) break;
    spans.unshift({month, start: cycle.start, end, plan: cycle.plan});
    end = DATE_UTILS.add(cycle.start, -1, 'day');
  }
  return spans;
};
