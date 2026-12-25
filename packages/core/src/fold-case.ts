import { isList } from "./is-list";
import type { FactValue } from "./types";

/** Turns text, and the text inside lists, to lower case. It does not depend on the locale. */
export const foldCase = (value: FactValue): FactValue => {
  if (typeof value === "string") {
    return value.toLowerCase();
  }
  return isList(value) ? value.map(foldCase) : value;
};
