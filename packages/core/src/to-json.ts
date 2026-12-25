import { isList } from "./is-list";
import type { FactValue, JsonValue } from "./types";

/**
 * Copies a value the way a `JSON.stringify` and `JSON.parse` round trip would leave it. Returns
 * `undefined` for a missing value.
 */
export const toJson = (value: FactValue): JsonValue | undefined => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "object" || value === null) {
    return value;
  }
  if (isList(value)) {
    return value.map((item) => toJson(item) ?? null);
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]): [string, JsonValue][] => {
      const json = toJson(item);
      return json === undefined ? [] : [[key, json]];
    }),
  );
};
