import {DATE_UTILS} from './date.utils';
import {getPlanTotals} from './plan-totals.utils';

describe('getPlanTotals', () => {
  const housing = {id: '1', name: 'Housing', color: '#111111'};
  const food = {id: '2', name: 'Food', color: '#222222'};
  // 10 on Mondays, 20 on Sundays, nothing on other days.
  const weeklyExpenses = [{dayOfWeek: 1, amount: 10}, {dayOfWeek: 0, amount: 20}];
  const plan = {salaryDayOfMonth: 1, weeklyExpenses, dailyExpenses: [], categories: [housing, food]};
  const range = (totals: ReturnType<typeof getPlanTotals>) =>
    [DATE_UTILS.format(totals!.start, 'date'), DATE_UTILS.format(totals!.end, 'date')];

  it('adds up the usual week over the current cycle', () => {
    // December 2026 has 4 Mondays (7, 14, 21, 28) and 4 Sundays (6, 13, 20, 27).
    const totals = getPlanTotals(plan, new Date(2026, 11, 30));
    expect(range(totals)).toEqual(['2026-12-01', '2026-12-31']);
    expect(totals).toEqual(jasmine.objectContaining({weekly: 120, total: 120, byCategory: []}));
  });

  it('uses the cycle that started last month before the salary day', () => {
    // Nov 10 to Dec 9: Mondays Nov 16, 23, 30, Dec 7 and Sundays Nov 15, 22, 29, Dec 6.
    const totals = getPlanTotals({...plan, salaryDayOfMonth: 10}, new Date(2026, 11, 5));
    expect(range(totals)).toEqual(['2026-11-10', '2026-12-09']);
    expect(totals!.weekly).toBe(120);
  });

  it('sums one-off expenses by category, uncategorized last', () => {
    const totals = getPlanTotals({
      ...plan,
      dailyExpenses: [
        {dayOfMonth: 1, amount: 500, comment: '', category: null},
        {dayOfMonth: 5, amount: 30, comment: '', category: food},
        {dayOfMonth: 1, amount: 200, comment: '', category: {...housing, name: 'Old name'}},
        {dayOfMonth: 20, amount: 40, comment: '', category: food},
        {dayOfMonth: 9, amount: 5, comment: ''},
      ],
    }, new Date(2026, 11, 30));
    expect(totals!.byCategory).toEqual([
      {category: housing, amount: 200},
      {category: food, amount: 70},
      {category: null, amount: 505},
    ]);
    expect(totals!.total).toBe(120 + 775);
  });

  it('leaves out one-off expenses on days the cycle does not have', () => {
    const dailyExpenses = [{dayOfMonth: 31, amount: 100, comment: ''}];
    expect(getPlanTotals({...plan, dailyExpenses}, new Date(2026, 10, 15))!.byCategory).toEqual([]);
    expect(getPlanTotals({...plan, dailyExpenses}, new Date(2026, 11, 15))!.byCategory.length).toBe(1);
  });

  it('starts on the last day of months without the salary day', () => {
    const totals = getPlanTotals({...plan, salaryDayOfMonth: 31}, new Date(2027, 1, 28));
    expect(range(totals)).toEqual(['2027-02-28', '2027-03-30']);
  });

  it('counts cleared amounts as zero and needs a valid salary day', () => {
    const dailyExpenses = [{dayOfMonth: 1, amount: null as unknown as number, comment: ''}];
    expect(getPlanTotals({...plan, dailyExpenses}, new Date(2026, 11, 30))!.total).toBe(120);
    expect(getPlanTotals({...plan, salaryDayOfMonth: 0}, new Date())).toBeNull();
    expect(getPlanTotals({...plan, salaryDayOfMonth: 32}, new Date())).toBeNull();
  });
});
