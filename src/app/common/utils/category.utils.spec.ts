import {CATEGORY_COLORS, getNextColor, resolveCategory} from './category.utils';

describe('category utils', () => {
  const food = {id: '1', name: 'Food', color: '#111111'};

  it('suggests a color that is not used yet', () => {
    expect(getNextColor([])).toBe(CATEGORY_COLORS[0]);
    expect(getNextColor([CATEGORY_COLORS[0].toUpperCase()])).toBe(CATEGORY_COLORS[1]);
    expect(CATEGORY_COLORS).toContain(getNextColor(CATEGORY_COLORS));
  });

  it('uses the current name and color of a category', () => {
    expect(resolveCategory({id: '1', name: 'Old name', color: '#222222'}, [food])).toEqual(food);
  });

  it('keeps a category that was removed from the plan', () => {
    expect(resolveCategory(food, [])).toEqual(food);
  });

  it('has no category for an expense without one', () => {
    expect(resolveCategory(undefined, [food])).toBeNull();
    expect(resolveCategory(null, [food])).toBeNull();
  });
});
