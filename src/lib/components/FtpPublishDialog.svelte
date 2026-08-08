<script lang="ts">
import type { PublishDialogState } from "$lib/publish-stream";

let {
  publishState = null,
  onClose,
}: {
  publishState: PublishDialogState | null;
  onClose: () => void;
} = $props();

let dialog = $state<HTMLDialogElement | null>(null);
let logEl = $state<HTMLPreElement | null>(null);

$effect(() => {
  if (publishState && dialog && !dialog.open) {
    dialog.showModal();
  }
});

$effect(() => {
  if (!publishState || !logEl) return;
  logEl.scrollTop = logEl.scrollHeight;
});

function closeDialog() {
  dialog?.close();
  onClose();
}

function titleFor(dialogState: PublishDialogState): string {
  if (dialogState.running) return "Publishing…";
  if (dialogState.ok) return "Publish succeeded";
  return "Publish failed";
}
</script>

<dialog
  bind:this={dialog}
  class="publish-dialog"
  onclose={onClose}
  onclick={(event) => {
    if (event.target === dialog) closeDialog();
  }}
>
  {#if publishState}
    <div class="publish-dialog-panel stack">
      <header class="publish-dialog-header">
        <h2>{titleFor(publishState)}</h2>
        <p class="flash" class:error={publishState.ok === false}>{publishState.summary}</p>
      </header>

      <pre bind:this={logEl} class="publish-log">{publishState.lines.join("\n")}</pre>

      <div class="inline-actions">
        <button type="button" onclick={closeDialog} disabled={publishState.running}>
          {publishState.running ? "Publishing…" : "Close"}
        </button>
      </div>
    </div>
  {/if}
</dialog>
