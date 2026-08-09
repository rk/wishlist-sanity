<script lang="ts">
import { invalidateAll } from "$app/navigation";
import {
  applyAiPlan,
  createAiPlan,
  rollbackAiPlan,
  type AiPlanResponse,
} from "$lib/ai-client";
import type { AiChange } from "$lib/types";
import { markdownToPlainText } from "$lib/plain-text";

let {
  listSlug,
  ready,
  preferredModel,
}: {
  listSlug: string;
  ready: boolean;
  preferredModel: string;
} = $props();

let instruction = $state("");
let running = $state(false);
let applying = $state(false);
let errorMessage = $state<string | null>(null);
let successMessage = $state<string | null>(null);
let preview = $state<AiPlanResponse | null>(null);
let rollbackPlanId = $state<string | null>(null);

async function runInstruction() {
  if (!ready || running || !instruction.trim()) return;

  running = true;
  errorMessage = null;
  successMessage = null;
  rollbackPlanId = null;

  try {
    preview = await createAiPlan({
      listSlug,
      instruction: instruction.trim(),
    });
  } catch (error) {
    preview = null;
    errorMessage = error instanceof Error ? error.message : "Instruction failed.";
  } finally {
    running = false;
  }
}

async function applyPreview() {
  if (!preview || applying) return;

  applying = true;
  errorMessage = null;

  try {
    const result = await applyAiPlan(preview.planId);
    rollbackPlanId = result.rollbackPlanId;
    successMessage = `Applied ${preview.changes.length} change(s).`;
    preview = null;
    instruction = "";
    await invalidateAll();
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Apply failed.";
  } finally {
    applying = false;
  }
}

function discardPreview() {
  preview = null;
}

async function undoLastApply() {
  if (!rollbackPlanId || applying) return;

  applying = true;
  errorMessage = null;

  try {
    const result = await rollbackAiPlan(rollbackPlanId);
    successMessage = `Restored ${result.restored} field(s).`;
    rollbackPlanId = null;
    await invalidateAll();
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Undo failed.";
  } finally {
    applying = false;
  }
}

function describeChange(change: AiChange): string {
  if (change.kind === "weight") {
    return `${change.before} → ${change.after}`;
  }
  return `"${change.before ?? ""}" → "${change.after}"`;
}
</script>

<section class="panel stack ai-panel">
  <h3>Quick instruction</h3>
  <p class="muted">
    Give one short instruction, preview proposed changes, then apply or discard. Undo restores the
    previous values for the last apply.
  </p>

  {#if !ready}
    <p class="flash error">
      Ollama is unavailable. Install it from
      <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">ollama.com</a>,
      set <code>OLLAMA_MODEL</code> in <code>.env</code> (currently <code>{preferredModel}</code>), pull a Ministral model, and check the home page status panel.
    </p>
  {:else}
    <label>
      Instruction
      <input
        type="text"
        bind:value={instruction}
        placeholder="promote all tea things"
        disabled={running || applying}
      />
    </label>

    <div class="inline-actions">
      <button type="button" onclick={runInstruction} disabled={running || applying || !instruction.trim()}>
        {running ? "Running…" : "Run"}
      </button>
      {#if rollbackPlanId}
        <button type="button" class="secondary" onclick={undoLastApply} disabled={applying}>
          Undo last apply
        </button>
      {/if}
    </div>
  {/if}

  {#if errorMessage}
    <p class="flash error">{errorMessage}</p>
  {/if}
  {#if successMessage}
    <p class="flash">{successMessage}</p>
  {/if}

  {#if preview}
    <div class="stack">
      <p class="ai-summary">{markdownToPlainText(preview.summary)}</p>
      {#if preview.changes.length === 0}
        <p class="muted">No changes proposed.</p>
      {:else}
        <table class="item-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Change</th>
              <th>Before → After</th>
            </tr>
          </thead>
          <tbody>
            {#each preview.changes as change (change.kind + "-" + change.itemId)}
              <tr>
                <td>{change.title}</td>
                <td>{change.kind === "weight" ? "Weight" : "Description"}</td>
                <td>{describeChange(change)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      <div class="inline-actions">
        <button type="button" onclick={applyPreview} disabled={applying || preview.changes.length === 0}>
          {applying ? "Applying…" : "Apply"}
        </button>
        <button type="button" class="secondary" onclick={discardPreview} disabled={applying}>
          Discard
        </button>
      </div>
    </div>
  {/if}
</section>

<style>
  .ai-summary {
    white-space: pre-wrap;
  }
</style>
