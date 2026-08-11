import { assertEquals, assertThrows } from "@std/assert";
import {
  appendPlanChange,
  clearPlansForTests,
  createPlan,
  discardPlan,
  getPlan,
  toPublicPlan,
  updatePlanSummary,
} from "./plans.ts";
import { computeProposedWeight } from "./tools/propose-weight-changes.ts";

Deno.test("computeProposedWeight supports set and delta modes", () => {
  assertEquals(computeProposedWeight(10, "set", 3), 3);
  assertEquals(computeProposedWeight(10, "delta", -4), 6);
});

Deno.test("plan store tracks pending plans and summaries", () => {
  clearPlansForTests();

  const plan = createPlan({
    listId: 1,
    instruction: "promote tea items",
  });

  appendPlanChange(plan.id, {
    kind: "weight",
    itemId: 7,
    title: "Tea mug",
    before: 0,
    after: -10,
  });
  updatePlanSummary(plan.id, "Promote tea mug");

  const stored = getPlan(plan.id);
  assertEquals(toPublicPlan(stored!).changes.length, 1);
  assertEquals(stored!.summary, "Promote tea mug");

  discardPlan(plan.id);
  assertThrows(() => discardPlan(plan.id));
});
