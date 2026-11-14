export type YearGroup<T> = { year: number; items: T[] };

/**
 * Groups registrations by camp year, newest year first, keeping the order of
 * the items within each year. `except` leaves one year out, such as the year
 * the hub already shows at the top.
 */
export function groupRegistrationsByYear<T extends { year: number }>(
  items: T[],
  except?: number | null,
): YearGroup<T>[] {
  const byYear = new Map<number, T[]>();
  for (const item of items) {
    if (item.year === except) continue;
    const group = byYear.get(item.year);
    if (group) group.push(item);
    else byYear.set(item.year, [item]);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, yearItems]) => ({ year, items: yearItems }));
}
