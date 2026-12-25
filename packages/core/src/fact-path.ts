import { InvalidFactPathError } from "@rulix/errors";

import { isList } from "./is-list";
import type { Facts, FactValue } from "./types";

// Own properties are the only ones read, so these are a second barrier: they reject rules that try
// to reach a prototype instead of silently treating them as a missing value.
const FORBIDDEN_SEGMENTS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** Splits a fact path into its segments, so that it can be checked once and read many times. */
export const parseFactPath = (path: string): readonly string[] => {
  const segments = path.split(".");

  for (const segment of segments) {
    if (segment === "") {
      throw new InvalidFactPathError({ path, reason: "it has an empty segment" });
    }
    if (FORBIDDEN_SEGMENTS.has(segment)) {
      throw new InvalidFactPathError({ path, reason: `"${segment}" is not allowed` });
    }
  }

  return segments;
};

const readProperty = (value: FactValue, key: string): FactValue => {
  if (typeof value !== "object" || value === null || !Object.hasOwn(value, key)) {
    return undefined;
  }
  if (isList(value)) {
    return key === "length" ? value.length : value[Number(key)];
  }
  return value[key];
};

/** Follows parsed segments through the facts. */
export const resolveFactPath = (facts: Facts, segments: readonly string[]): FactValue => {
  let value: FactValue = facts;

  for (const segment of segments) {
    value = readProperty(value, segment);
  }

  return value;
};

/**
 * Reads a value from the facts by its path, without mutating them.
 *
 * A path is a list of keys separated by dots. Array items are read by their index, and arrays also
 * expose `length`. Only own properties are read. Keys that contain a dot cannot be addressed.
 *
 * @returns The value, or `undefined` when the path does not lead to one. A `null` fact is returned
 * as `null`, but nothing can be read through it.
 * @throws {InvalidFactPathError} When the path has an empty segment, or a segment named `__proto__`,
 * `constructor` or `prototype`.
 *
 * @example
 * ```ts
 * const facts = { cart: { total: 120, items: [{ sku: "A-1" }] } };
 *
 * readFact(facts, "cart.total"); // 120
 * readFact(facts, "cart.items.0.sku"); // "A-1"
 * readFact(facts, "cart.coupon"); // undefined
 * ```
 */
export const readFact = (facts: Facts, path: string): FactValue =>
  resolveFactPath(facts, parseFactPath(path));
