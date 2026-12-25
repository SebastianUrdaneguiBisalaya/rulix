import { describe, expect, test } from "bun:test";

import {
  ActionFailedError,
  createEngine,
  InvalidRuleError,
  RulixError,
  UnusedActionError,
} from "@rulix/core";
import type { Action, Facts, Rule } from "@rulix/core";

const rule = (id: string, type: string, priority: number): Rule => ({
  id,
  priority,
  when: { fact: "cart.total", operator: "greaterThan", value: 100 },
  then: { type, params: { id } },
});

const rules = [rule("low", "notify", 1), rule("high", "discount", 2)];
const facts: Facts = { cart: { total: 120 } };

const failureOf = async (engineRun: Promise<object>): Promise<ActionFailedError | undefined> => {
  try {
    await engineRun;
  } catch (error) {
    if (error instanceof ActionFailedError) {
      return error;
    }
  }
  return undefined;
};

describe("custom actions", () => {
  test("receive the outcome and the facts, one at a time and in order", async () => {
    const log: string[] = [];
    const engine = createEngine({
      rules,
      actions: {
        discount: async (outcome, received) => {
          log.push(`start ${outcome.ruleId}`);
          await Bun.sleep(5);
          log.push(`end ${outcome.ruleId} ${JSON.stringify(outcome.params)} ${received === facts}`);
        },
        notify: (outcome) => {
          log.push(`start ${outcome.ruleId}`);
        },
      },
    });

    const result = await engine.run(facts);

    expect(log).toEqual(["start high", 'end high {"id":"high"} true', "start low"]);
    expect(result).toEqual(engine.evaluate(facts));
  });

  test("are not run by evaluate", () => {
    let calls = 0;
    const count: Action = () => {
      calls += 1;
    };

    createEngine({ rules, actions: { discount: count, notify: count } }).evaluate(facts);

    expect(calls).toBe(0);
  });

  test("are optional for an outcome", async () => {
    const withoutActions = createEngine({ rules });
    const prototypeNames = createEngine({ rules: [rule("a", "toString", 0)], actions: {} });

    expect((await withoutActions.run(facts)).outcomes).toHaveLength(2);
    expect((await prototypeNames.run(facts)).outcomes).toHaveLength(1);
  });

  test.each(["discont", "Discount", "toString"])(
    "cannot be named %s when no rule has that outcome type",
    (name) => {
      const create = (): void => {
        createEngine({ rules, actions: { [name]: () => {} } });
      };

      expect(create).toThrow(UnusedActionError);
      expect(create).toThrow(RulixError);
      expect(create).toThrow(name);
    },
  );

  test("can be shared by engines that do not use all of them", async () => {
    const ran: string[] = [];
    const record: Action = ({ ruleId }) => {
      ran.push(ruleId);
    };

    const engine = createEngine({
      rules,
      actions: { discount: record, unused: record },
      allowUnusedActions: true,
    });
    await engine.run(facts);

    expect(ran).toEqual(["high"]);
  });

  test("can be required for every rule, which finds a misspelled type", () => {
    const actions = { discount: () => {}, notify: () => {} };
    const misspelled = [...rules, rule("typo", "discont", 0)];

    expect(() => createEngine({ rules, actions, requireActions: true })).not.toThrow();
    expect(() => createEngine({ rules: misspelled, actions })).not.toThrow();
    expect(() => createEngine({ rules: misspelled, actions, requireActions: true })).toThrow(
      new InvalidRuleError({ ruleId: "typo", reason: 'no action is named "discont"' }),
    );
    expect(() => createEngine({ rules, requireActions: true })).toThrow(InvalidRuleError);
  });

  test("report the misspelled rule before the action that it leaves unused", () => {
    const options = {
      rules: [rule("typo", "discont", 0)],
      actions: { discount: () => {} },
      requireActions: true,
    };

    expect(() => createEngine(options)).toThrow(InvalidRuleError);
  });

  test("run only for matching rules, and only the first with the first strategy", async () => {
    const ran: string[] = [];
    const record: Action = ({ ruleId }) => {
      ran.push(ruleId);
    };
    const engine = createEngine({
      rules,
      strategy: "first",
      actions: { discount: record, notify: record },
    });

    await engine.run({ cart: { total: 1 } });
    await engine.run(facts);

    expect(ran).toEqual(["high"]);
  });

  test.each<[string, Action]>([
    [
      "throws",
      () => {
        throw new RangeError("boom");
      },
    ],
    ["rejects", () => Promise.reject(new RangeError("boom"))],
  ])("report an action that %s and stop", async (_, discount) => {
    let notified = false;
    const engine = createEngine({
      rules,
      actions: {
        discount,
        notify: () => {
          notified = true;
        },
      },
    });

    const failure = await failureOf(engine.run(facts));

    expect(failure).toBeInstanceOf(RulixError);
    expect(failure).toMatchObject({ code: "ACTION_FAILED", ruleId: "high", action: "discount" });
    expect(failure?.cause).toBeInstanceOf(RangeError);
    expect(notified).toBe(false);
  });

  test("wrap a thrown value that is not an error", async () => {
    const engine = createEngine({
      rules,
      actions: { discount: () => Promise.reject("offline") },
    });

    const failure = await failureOf(engine.run(facts));

    expect(failure?.cause).toHaveProperty("message", "offline");
  });

  test("are not run when the evaluation fails", async () => {
    let ran = false;
    const engine = createEngine({
      rules: [{ id: "f", when: { fact: "a", operator: "fail", value: 1 }, then: { type: "x" } }],
      operators: {
        fail: () => {
          throw new RangeError("operator");
        },
      },
      actions: {
        x: () => {
          ran = true;
        },
      },
    });

    const failure = await engine.run(facts).then(
      () => undefined,
      (error: Error) => error,
    );

    expect(failure).toBeInstanceOf(RangeError);
    expect(ran).toBe(false);
  });
});
