<script lang="ts">
import { invalidateAll } from "$app/navigation";
import {
  applyAiPlan,
  createAiPlan,
  rollbackAiPlan,
  type AiPlanResponse,
} from "$lib/ai-client";
import type { AiChange } from "$lib/types";
import { markdownToHtml } from "$lib/plain-text";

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

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function formatToolCallPayload(call: {
  arguments: Record<string, unknown>;
  result?: unknown;
  error?: string;
}): string {
  const payload: Record<string, unknown> = { arguments: call.arguments };
  if (call.error) {
    payload.error = call.error;
  } else if (call.result !== undefined) {
    payload.result = call.result;
  }
  return formatJson(payload);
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
      <div class="ai-summary">{@html markdownToHtml(preview.summary)}</div>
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

      <details class="ai-audit">
        <summary>Audit trail</summary>
        <div class="ai-audit-body stack">
          {#if preview.decisions.length === 0 && preview.toolCalls.length === 0}
            <p class="muted">No decisions or tool calls recorded.</p>
          {:else}
            {#if preview.decisions.length > 0}
              <div class="stack">
                <p class="muted ai-audit-label">Decisions</p>
                <ul class="ai-decisions">
                  {#each preview.decisions as decision, i (i)}
                    <li class="muted">{@html markdownToHtml(decision)}</li>
                  {/each}
                </ul>
              </div>
            {/if}

            {#if preview.toolCalls.length > 0}
              <div class="stack">
                <p class="muted ai-audit-label">Tool calls</p>
                {#each preview.toolCalls as call, i (`${call.name}-${i}`)}
                  <div class="ai-tool-call">
                    <code>{call.name}</code>
                    <pre>{formatToolCallPayload(call)}</pre>
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </div>
      </details>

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
  .ai-summary :global(p),
  .ai-summary :global(ul),
  .ai-decisions :global(p),
  .ai-decisions :global(ul) {
    margin: 0.35rem 0;
  }

  .ai-summary :global(p:first-child),
  .ai-summary :global(ul:first-child),
  .ai-decisions :global(p:first-child),
  .ai-decisions :global(ul:first-child) {
    margin-top: 0;
  }

  .ai-summary :global(p:last-child),
  .ai-summary :global(ul:last-child),
  .ai-decisions :global(p:last-child),
  .ai-decisions :global(ul:last-child) {
    margin-bottom: 0;
  }

  .ai-summary :global(code),
  .ai-decisions :global(code),
  .ai-tool-call code {
    font-size: 0.9em;
  }

  .ai-audit {
    border: 1px solid var(--line);
    border-radius: 0.65rem;
    background: rgba(255, 253, 249, 0.55);
    padding: 0.55rem 0.75rem;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .ai-audit summary {
    cursor: pointer;
    color: var(--ink);
    font-weight: 600;
  }

  .ai-audit-body {
    margin-top: 0.75rem;
    gap: 0.75rem;
  }

  .ai-audit-label {
    margin: 0;
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ai-decisions {
    margin: 0;
    padding-left: 1.1rem;
    display: grid;
    gap: 0.4rem;
  }

  .ai-tool-call {
    display: grid;
    gap: 0.35rem;
  }

  .ai-tool-call pre {
    margin: 0;
    padding: 0.55rem 0.65rem;
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: 0.45rem;
    background: rgba(28, 23, 18, 0.04);
    color: var(--ink);
    font-size: 0.78rem;
    line-height: 1.4;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
