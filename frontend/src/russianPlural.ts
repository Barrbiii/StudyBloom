const rules = new Intl.PluralRules('ru');
/** Nominative count labels: минута / минуты / минут, including fractional values. */
export function russianPlural(value: number, forms: readonly [string, string, string]): string {
  const category = rules.select(value);
  return forms[category === 'one' ? 0 : category === 'few' || category === 'other' ? 1 : 2];
}
