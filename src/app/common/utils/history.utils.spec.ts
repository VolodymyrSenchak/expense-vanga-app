import {getDefaultExpectedExpensesModel, MonthlyExpectedExpensesModel} from '@common/models';
import {DATE_UTILS} from './date.utils';
import {getCycleSpans, getCycleStart, getEffectiveMonth, getRangeStartMonth} from './history.utils';

describe('history utils', () => {
  const plan = (effectiveMonth: string, salaryDayOfMonth: number): MonthlyExpectedExpensesModel => ({
    effectiveMonth,
    payload: {...getDefaultExpectedExpensesModel(), salaryDayOfMonth},
  });
  const day = (date: Date) => DATE_UTILS.format(date, 'date');
  const spans = (plans: MonthlyExpectedExpensesModel[], range: number, today: Date) =>
    getCycleSpans(plans, range, today).map(s => [s.month, day(s.start), day(s.end), s.plan.effectiveMonth]);

  it('assigns a plan to this month from the salary day on, otherwise to the previous month', () => {
    expect(getEffectiveMonth(14, new Date(2026, 11, 14))).toBe('2026-12');
    expect(getEffectiveMonth(14, new Date(2026, 11, 13))).toBe('2026-11');
    expect(getEffectiveMonth(14, new Date(2027, 0, 13))).toBe('2026-12');
    expect(getEffectiveMonth(31, new Date(2026, 10, 30))).toBe('2026-10');
  });

  it('moves salary days 29 to 31 to the last day of shorter months', () => {
    expect(day(getCycleStart('2026-11', 31))).toBe('2026-11-30');
    expect(day(getCycleStart('2027-02', 29))).toBe('2027-02-28');
    expect(day(getCycleStart('2028-02', 30))).toBe('2028-02-29');
    expect(day(getCycleStart('2026-12', 31))).toBe('2026-12-31');
  });

  it('requests one month more than the range, for days before the salary day', () => {
    expect(getRangeStartMonth(3, new Date(2027, 0, 5))).toBe('2026-10');
  });

  it('runs each plan until the day before the next one starts', () => {
    const plans = [plan('2026-10', 14), plan('2026-11', 12), plan('2026-12', 10)];
    expect(spans(plans, 3, new Date(2026, 11, 23))).toEqual([
      ['2026-10', '2026-10-14', '2026-11-11', '2026-10'],
      ['2026-11', '2026-11-12', '2026-12-09', '2026-11'],
      ['2026-12', '2026-12-10', '2026-12-23', '2026-12'],
    ]);
  });

  it('counts the current cycle as the previous month before the salary day', () => {
    const plans = [plan('2026-09', 14)];
    expect(spans(plans, 3, new Date(2026, 11, 13)).map(s => s[0])).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(spans(plans, 3, new Date(2026, 11, 14)).map(s => s[0])).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('carries the latest earlier plan into gaps, across the year boundary', () => {
    const plans = [plan('2026-12', 5), plan('2026-08', 20), plan('2025-01', 1)];
    expect(spans(plans, 6, new Date(2027, 1, 10))).toEqual([
      ['2026-09', '2026-09-20', '2026-10-19', '2026-08'],
      ['2026-10', '2026-10-20', '2026-11-19', '2026-08'],
      ['2026-11', '2026-11-20', '2026-12-04', '2026-08'],
      ['2026-12', '2026-12-05', '2027-01-04', '2026-12'],
      ['2027-01', '2027-01-05', '2027-02-04', '2026-12'],
      ['2027-02', '2027-02-05', '2027-02-10', '2026-12'],
    ]);
  });

  it('keeps cycles on salary day 31 contiguous through February', () => {
    expect(spans([plan('2026-12', 31)], 3, new Date(2027, 2, 15))).toEqual([
      ['2026-12', '2026-12-31', '2027-01-30', '2026-12'],
      ['2027-01', '2027-01-31', '2027-02-27', '2026-12'],
      ['2027-02', '2027-02-28', '2027-03-15', '2026-12'],
    ]);
  });

  it('starts at the first saved plan and ignores rows without a month', () => {
    const plans = [plan('', 1), {...plan('', 1), effectiveMonth: null as unknown as string}, plan('2026-12', 14)];
    expect(spans(plans, 12, new Date(2026, 11, 23))).toEqual([
      ['2026-12', '2026-12-14', '2026-12-23', '2026-12'],
    ]);
    expect(spans([], 3, new Date(2026, 11, 23))).toEqual([]);
  });
});
