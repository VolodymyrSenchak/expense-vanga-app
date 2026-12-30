import {Category} from '../models/category.model';

/** Suggested colors for new categories. Mid-tones, so they show on both the light and the dark theme. */
export const CATEGORY_COLORS = [
  '#2f80ed', '#d9730d', '#9b51e0', '#0e9384', '#d64545', '#b7860b', '#c2437a', '#5b7083',
];

/** The first suggested color that is not taken yet. Colors repeat once all of them are used. */
export function getNextColor(usedColors: string[]): string {
  const used = usedColors.map(c => c.toLowerCase());
  return CATEGORY_COLORS.find(c => !used.includes(c)) ?? CATEGORY_COLORS[used.length % CATEGORY_COLORS.length];
}

/**
 * The current version of an expense's category, so renames and new colors apply to past expenses too.
 * A category removed from the plan stays as it was when the expense was saved.
 */
export function resolveCategory(saved: Category | null | undefined, categories: Category[]): Category | null {
  return categories.find(c => c.id === saved?.id) ?? saved ?? null;
}
