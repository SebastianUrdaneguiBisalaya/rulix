import { isList } from "./is-list";
import type { Facts, FactValue } from "./types";

// As in JSON, a key whose value is `undefined` is the same as a missing key.
const definedKeys = (value: Facts): readonly string[] =>
  Object.keys(value).filter((key) => value[key] !== undefined);

/** Compares two values by their content. The order of object keys does not matter. */
export const isEqual = (left: FactValue, right: FactValue): boolean => {
  if (left === right) {
    return true;
  }
  if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) {
    return false;
  }
  if (isList(left)) {
    return (
      isList(right) &&
      left.length === right.length &&
      left.every((item, index) => isEqual(item, right[index]))
    );
  }
  if (isList(right)) {
    return false;
  }

  const keys = definedKeys(left);
  return (
    keys.length === definedKeys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && isEqual(left[key], right[key]))
  );
};
