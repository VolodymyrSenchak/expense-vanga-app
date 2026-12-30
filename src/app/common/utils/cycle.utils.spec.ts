import {getCycleDates, getCycleInfo} from './cycle.utils';
import {ExpenseForDay} from '@common/models/current-expenses.model';
import {DATE_UTILS} from './date.utils';

const rows = (from: string, days: number): ExpenseForDay[] =>
  Array.from({length: days}, (_, i) => ({date: DATE_UTILS.format(DATE_UTILS.add(from, i, 'day'), 'date')} as ExpenseForDay));

describe('getCycleDates', () => {
  const span = (salaryDay: number, today: Date) => {
    const dates = getCycleDates(salaryDay, today).map(d => DATE_UTILS.format(d, 'date'));
    return [dates[0], dates.at(-1), dates.length];
  };

  it('runs from the salary day through the day before the next one', () => {
    expect(span(1, new Date(2026, 9, 9))).toEqual(['2026-10-01', '2026-10-31', 31]);
    expect(span(10, new Date(2026, 9, 10))).toEqual(['2026-10-10', '2026-11-09', 31]);
    expect(span(10, new Date(2026, 9, 9))).toEqual(['2026-09-10', '2026-10-09', 30]);
  });

  it('starts on the last day of months without the salary day', () => {
    expect(span(31, new Date(2026, 10, 15))).toEqual(['2026-10-31', '2026-11-29', 30]);
    expect(span(31, new Date(2027, 1, 28))).toEqual(['2027-02-28', '2027-03-30', 31]);
  });
});

describe('getCycleInfo', () => {
  it('names a cycle starting on the 1st after its own month', () => {
    expect(getCycleInfo(rows('2026-10-01', 31))).toEqual({monthName: 'October', start: 'Oct 1', end: 'Oct 31'});
  });

  it('names a late-salary cycle after the month holding most days', () => {
    expect(getCycleInfo(rows('2026-09-25', 30))).toEqual({monthName: 'October', start: 'Sep 25', end: 'Oct 24'});
    expect(getCycleInfo(rows('2026-09-10', 30))).toEqual({monthName: 'September', start: 'Sep 10', end: 'Oct 9'});
  });

  it('returns null without rows', () => {
    expect(getCycleInfo([])).toBeNull();
  });
});
