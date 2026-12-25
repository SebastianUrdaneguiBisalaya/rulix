import type { Facts, FactValue } from "./types";

/** `Array.isArray` for fact values: it narrows readonly arrays without widening their items. */
export const isList = (value: Facts | FactValue): value is readonly FactValue[] =>
  Array.isArray(value);
