import {
  executeGetItemContext,
  getItemContextToolDefinition,
} from "$lib/server/ai/tools/get-item-context";
import {
  executeListItems,
  listItemsToolDefinition,
} from "$lib/server/ai/tools/list-items";
import {
  executeProposeDescription,
  proposeDescriptionToolDefinition,
} from "$lib/server/ai/tools/propose-description";
import {
  executeProposeWeightChanges,
  proposeWeightChangesToolDefinition,
} from "$lib/server/ai/tools/propose-weight-changes";
import {
  executeSearchItems,
  searchItemsToolDefinition,
} from "$lib/server/ai/tools/search-items";
import type { ToolContext } from "$lib/server/ai/tools/types";

export const toolDefinitions = [
  listItemsToolDefinition,
  searchItemsToolDefinition,
  proposeWeightChangesToolDefinition,
  proposeDescriptionToolDefinition,
  getItemContextToolDefinition,
];

type ToolExecutor = (
  args: Record<string, unknown>,
  ctx: ToolContext,
) => unknown;

const executors: Record<string, ToolExecutor> = {
  list_items: executeListItems,
  search_items: executeSearchItems,
  propose_weight_changes: executeProposeWeightChanges,
  propose_description: executeProposeDescription,
  get_item_context: executeGetItemContext,
};

export function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): unknown {
  const executor = executors[name];
  if (!executor) {
    throw new Error(`Unknown tool: ${name}`);
  }
  return executor(args, ctx);
}
