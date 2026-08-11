import { assertEquals } from "@std/assert";
import {
  collectSearchMatchIds,
  extractTargetWeight,
  hasSuccessfulProposeCall,
  normalizeToolArguments,
} from "./run-instruction.ts";
import type { AiToolCall } from "$lib/types";

Deno.test("extractTargetWeight reads promote-to and set-to forms", () => {
  assertEquals(extractTargetWeight("Promote all dice or RPG things to -5"), -5);
  assertEquals(extractTargetWeight("set weight to 0"), 0);
  assertEquals(extractTargetWeight("demote expensive items to 10"), 10);
  assertEquals(extractTargetWeight("promote tea items"), null);
  assertEquals(extractTargetWeight("demote all $$$ things"), null);
});

Deno.test("normalizeToolArguments forces set mode when target weight is known", () => {
  const normalized = normalizeToolArguments(
    "propose_weight_changes",
    { item_ids: [1, 2], mode: "delta", value: -5, list_id: 1234 },
    -5,
  );
  assertEquals(normalized, {
    item_ids: [1, 2],
    mode: "set",
    value: -5,
  });
});

Deno.test("normalizeToolArguments leaves delta alone without a target weight", () => {
  const normalized = normalizeToolArguments(
    "propose_weight_changes",
    { item_ids: [1], mode: "delta", value: -10 },
    null,
  );
  assertEquals(normalized, {
    item_ids: [1],
    mode: "delta",
    value: -10,
  });
});

Deno.test("collectSearchMatchIds gathers unique ids from search tool results", () => {
  const toolCalls: AiToolCall[] = [
    {
      name: "search_items",
      arguments: { query: "dice OR rpg" },
      result: {
        matches: [
          { id: 10, title: "Dice A", weight: 0 },
          { id: 11, title: "Dice B", weight: 0 },
        ],
      },
    },
    {
      name: "search_items",
      arguments: { query: "rpg" },
      result: {
        matches: [
          { id: 11, title: "Dice B", weight: 0 },
          { id: 12, title: "RPG C", weight: 0 },
        ],
      },
    },
    {
      name: "search_items",
      arguments: { query: "fail" },
      error: "boom",
    },
  ];

  assertEquals(collectSearchMatchIds(toolCalls), [10, 11, 12]);
});

Deno.test("hasSuccessfulProposeCall requires a propose_* tool without error", () => {
  assertEquals(hasSuccessfulProposeCall([]), false);
  assertEquals(
    hasSuccessfulProposeCall([
      { name: "search_items", arguments: { query: "dice" }, result: { matches: [] } },
    ]),
    false,
  );
  assertEquals(
    hasSuccessfulProposeCall([
      {
        name: "propose_weight_changes",
        arguments: { item_ids: [1], mode: "set", value: -5 },
        error: "failed",
      },
    ]),
    false,
  );
  assertEquals(
    hasSuccessfulProposeCall([
      {
        name: "propose_weight_changes",
        arguments: { item_ids: [1], mode: "set", value: -5 },
        result: { proposals: [] },
      },
    ]),
    true,
  );
});
