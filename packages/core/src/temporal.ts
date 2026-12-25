/**
 * What a text says: a day, a time of day, a date and time without a zone, or a moment, which is a
 * date and time with one. Only values of the same kind can be compared.
 */
export type TemporalKind = "date" | "time" | "dateTime" | "moment";

/** A date or a time in a form that can be compared. */
export interface Temporal {
  readonly kind: TemporalKind;
  /** Whole seconds: since the year 0 for dates, since midnight for times. */
  readonly seconds: number;
  /** Digits after the seconds, padded to nine so that they compare as text. */
  readonly fraction: string;
}

const DATE = String.raw`(\d{4})-(\d{2})-(\d{2})`;
const TIME = String.raw`(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?`;
const ZONE = String.raw`(Z|[+-]\d{2}:\d{2})`;

// Each part is optional: a date, a time, or both with `T` and an optional zone.
const PATTERN = new RegExp(`^(?:${DATE}(?:T${TIME}${ZONE}?)?|${TIME})$`, "u");

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeapYear = (year: number): boolean =>
  year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

// Days since 1 March of the year 0. Counting years from March leaves the leap day at the end.
const dayNumber = (year: number, month: number, day: number): number => {
  const fromMarch = month > 2 ? year : year - 1;
  const monthFromMarch = (month + 9) % 12;

  return (
    fromMarch * 365 +
    Math.floor(fromMarch / 4) -
    Math.floor(fromMarch / 100) +
    Math.floor(fromMarch / 400) +
    Math.floor((monthFromMarch * 153 + 2) / 5) +
    day -
    1
  );
};

const secondsOfDay = (hour: string, minute: string, second: string): number | undefined => {
  const hours = Number(hour);
  const minutes = Number(minute);
  const seconds = Number(second);

  return hours < 24 && minutes < 60 && seconds < 60
    ? hours * 3600 + minutes * 60 + seconds
    : undefined;
};

const zoneSeconds = (zone: string): number | undefined => {
  if (zone === "Z") {
    return 0;
  }

  const offset = secondsOfDay(zone.slice(1, 3), zone.slice(4), "0");

  return offset === undefined || !zone.startsWith("-") ? offset : -offset;
};

/**
 * Reads `YYYY-MM-DD`, `HH:MM`, or both joined by `T` with an optional `Z` or `+HH:MM`. Times accept
 * seconds with up to nine decimals. Returns `undefined` for any other text, and for days and times
 * that do not exist.
 */
export const parseTemporal = (text: string): Temporal | undefined => {
  const match = PATTERN.exec(text);

  if (match === null) {
    return undefined;
  }

  const [, year, month, day, hour, minute, second = "0", digits = "", zone] = match;
  const [, , , , , , , , , timeHour, timeMinute, timeSecond = "0", timeDigits = ""] = match;

  if (year === undefined || month === undefined || day === undefined) {
    const seconds = secondsOfDay(timeHour ?? "", timeMinute ?? "", timeSecond);

    return seconds === undefined
      ? undefined
      : { kind: "time", seconds, fraction: timeDigits.padEnd(9, "0") };
  }

  const dayOfMonth = Number(day);
  const monthOfYear = Number(month);
  const exists =
    dayOfMonth >= 1 &&
    dayOfMonth <= (DAYS_IN_MONTH[monthOfYear - 1] ?? 0) &&
    (monthOfYear !== 2 || dayOfMonth <= 28 || isLeapYear(Number(year)));

  if (!exists) {
    return undefined;
  }

  const midnight = dayNumber(Number(year), monthOfYear, dayOfMonth) * 86_400;
  const fraction = digits.padEnd(9, "0");

  if (hour === undefined || minute === undefined) {
    return { kind: "date", seconds: midnight, fraction };
  }

  const time = secondsOfDay(hour, minute, second);
  const offset = zone === undefined ? 0 : zoneSeconds(zone);

  if (time === undefined || offset === undefined) {
    return undefined;
  }

  return {
    kind: zone === undefined ? "dateTime" : "moment",
    seconds: midnight + time - offset,
    fraction,
  };
};

/** Negative, zero or positive as `left` is before, at or after `right`, of the same kind. */
export const compareTemporal = (left: Temporal, right: Temporal): number => {
  if (left.seconds !== right.seconds) {
    return left.seconds - right.seconds;
  }
  if (left.fraction === right.fraction) {
    return 0;
  }
  return left.fraction < right.fraction ? -1 : 1;
};
