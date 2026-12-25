const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

/** Whether a value is a calendar date that exists, written as `YYYY-MM-DD`. */
export const isIsoDate = (value: string): boolean => {
  if (!ISO_DATE.test(value)) {
    return false;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8));

  return (
    day >= 1 &&
    day <= (DAYS_IN_MONTH[month - 1] ?? 0) &&
    (month !== 2 || day <= 28 || isLeapYear(year))
  );
};
