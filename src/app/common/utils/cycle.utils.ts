import {ExpenseForDay} from '@common/models/current-expenses.model';
import {DATE_UTILS} from './date.utils';
import {addMonths, getCycleStart} from './history.utils';

export interface CycleInfo {
  /** Month holding most days of the cycle, e.g. "October". */
  monthName: string;
  /** First and last day, e.g. "Oct 1" and "Oct 31". */
  start: string;
  end: string;
}

/** Days of the salary cycle `today` is in: from the salary day through the day before the next one. */
export const getCycleDates = (salaryDayOfMonth: number, today: Date): Date[] => {
  const thisMonth = DATE_UTILS.format(today, 'date').slice(0, 7);
  const hasStarted = !DATE_UTILS.isBefore(today, getCycleStart(thisMonth, salaryDayOfMonth));
  const month = hasStarted ? thisMonth : addMonths(thisMonth, -1);
  const nextStart = getCycleStart(addMonths(month, 1), salaryDayOfMonth);

  const dates: Date[] = [];
  let date = getCycleStart(month, salaryDayOfMonth);
  while (DATE_UTILS.isBefore(date, nextStart)) {
    dates.push(date);
    date = DATE_UTILS.add(date, 1, 'day');
  }
  return dates;
};

/** Names the salary cycle for page titles. Display only; the rows come from CurrentExpensesService. */
export const getCycleInfo = (expenses: ExpenseForDay[]): CycleInfo | null => {
  if (!expenses.length) return null;

  const daysPerMonth = new Map<string, {count: number; date: string}>();
  for (const e of expenses) {
    const key = e.date.substring(0, 7);
    const entry = daysPerMonth.get(key) ?? {count: 0, date: e.date};
    entry.count++;
    daysPerMonth.set(key, entry);
  }
  const majority = [...daysPerMonth.values()].reduce((best, m) => m.count > best.count ? m : best);

  return {
    monthName: DATE_UTILS.format(majority.date, 'month-name'),
    start: DATE_UTILS.format(expenses[0].date, 'short-month-day'),
    end: DATE_UTILS.format(expenses[expenses.length - 1].date, 'short-month-day'),
  };
};
