<script lang="ts">
import { enhance } from "$app/forms";
import FtpPublishDialog from "$lib/components/FtpPublishDialog.svelte";
import { startPublishStream } from "$lib/publish-client";
import type { PublishDialogState } from "$lib/publish-stream";

let { data, form } = $props();
let publishState = $state<PublishDialogState | null>(null);
let publishAbort = $state<AbortController | null>(null);

function startPublish() {
  if (publishState?.running) return;
  publishAbort?.abort();
  publishAbort = startPublishStream((state) => {
    publishState = state;
  });
}

function closePublishDialog() {
  publishAbort?.abort();
  publishAbort = null;
  publishState = null;
}
</script>

<FtpPublishDialog publishState={publishState} onClose={closePublishDialog} />

<section class="panel stack">
	<h2>Your lists</h2>

	{#if form?.createSuccess}
		<p class="flash">List created.</p>
	{/if}
	{#if form?.createError}
		<p class="flash error">{form.createError}</p>
	{/if}

	{#if data.lists.length === 0}
		<p class="muted">No lists yet. Create one for each person or occasion.</p>
	{:else}
		<div class="list-cards">
			{#each data.lists as list (list.id)}
				<article class="list-card">
					<h3><a href="/lists/{list.slug}">{list.name}</a></h3>
					{#if list.description}
						<p class="muted">{list.description}</p>
					{/if}
					<div class="inline-actions">
						<a class="button secondary" href="/lists/{list.slug}">Manage items</a>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</section>

<section class="panel stack">
  <h2>Create a list</h2>
  <form method="POST" action="?/createList" use:enhance>
    <div class="stack">
      <label>
				Name
				<input name="name" required placeholder="Robert, Birthday 2026, etc." />
			</label>
      <label>
				Description
				<textarea name="description" placeholder="Optional context for visitors"></textarea>
			</label>
      <div class="inline-actions">
        <button type="submit">Create list</button>
      </div>
    </div>
  </form>
</section>

<section class="panel stack">
  <h2>Local AI (Ollama)</h2>
  <p class="muted">
    Optional local LLM for quick list instructions and description improvements. Requires
    <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">Ollama</a>
    and the configured model below.
  </p>

  <dl class="setup-grid">
    <div>
      <dt>Host</dt>
      <dd><code>{data.ollama.host}</code></dd>
    </div>
    <div>
      <dt>Model (<code>OLLAMA_MODEL</code>)</dt>
      <dd><code>{data.ollama.model}</code></dd>
      {#if data.ollama.resolvedModel && data.ollama.resolvedModel !== data.ollama.model}
        <dd class="muted">Using installed: <code>{data.ollama.resolvedModel}</code></dd>
      {/if}
    </div>
    <div>
      <dt>Status</dt>
      <dd>
        {#if !data.ollama.enabled}
          <span class="muted">Disabled (<code>OLLAMA_ENABLED=false</code>)</span>
        {:else if data.ollama.ready}
          <span class="flash">Ready</span>
        {:else if !data.ollama.available}
          <span class="flash error">Not running — start Ollama</span>
        {:else}
          <span class="flash error">
            Pull <code>{data.ollama.model}</code> or any Ministral model (for example
            <code>ollama pull ministral-3:3b</code>)
          </span>
        {/if}
      </dd>
    </div>
  </dl>

  <p class="muted">
    Use <code>deno task ai:check</code> from the project root to verify connectivity and model install.
  </p>
</section>

<section class="panel stack">
  <h2>Browser extension import</h2>
  <p class="muted">
    Bulk import from Amazon wishlists and Shop.app Saved uses the Chrome MV3 extension in
    <code>extension/</code>. Load it unpacked in Brave, then pick a target list from the popup.
  </p>

  <dl class="setup-grid">
    <div>
      <dt>API base URL</dt>
      <dd><code>{data.extension.apiOrigin}</code></dd>
      <dd class="muted">Set this in the extension options (default matches dev server).</dd>
    </div>
    <div>
      <dt>Extension ID in <code>.env</code></dt>
      <dd>
        {#if data.extension.extensionIdConfigured}
          <span class="flash">Configured</span>
        {:else}
          <span class="flash error">Not set — copy ID from <code>brave://extensions</code></span>
        {/if}
      </dd>
      <dd class="muted">Set <code>IMPORT_EXTENSION_ID</code> after loading unpacked.</dd>
    </div>
    <div>
      <dt>API token</dt>
      <dd>
        {#if data.extension.tokenConfigured}
          <span class="flash">Required (<code>IMPORT_API_TOKEN</code> is set)</span>
        {:else}
          <span class="muted">Optional — leave extension token blank</span>
        {/if}
      </dd>
    </div>
  </dl>

  <ol class="setup-steps muted">
    <li>Run <code>deno task dev</code> and create at least one list.</li>
    <li>
      Brave → <code>brave://extensions</code> → Developer mode → Load unpacked → select
      <code>extension/</code>.
    </li>
    <li>Copy the extension ID into <code>IMPORT_EXTENSION_ID</code> in <code>.env</code> and restart dev.</li>
    <li>Open an Amazon wishlist or Shop Saved page → extension popup → choose list → Import.</li>
    <li>Or right-click a product (or product link) → <strong>Save to Wishlist</strong> → pick a list.</li>
  </ol>

  <p class="muted">
    See the README section <strong>Import via browser extension</strong> for full setup steps.
    There is no paste-URL import in the admin UI.
  </p>
</section>

<section class="panel stack">
  <h2>Publish</h2>
  <p class="muted">
		Builds a filterable static site from all unpurchased items, blocks search engines, and uploads via
		FTP using your `.env` settings. Preview opens the generated site in a new tab without uploading.
		Publish syncs remote purchase records first. Visitors mark items on the live site with
		<strong>I Bought This</strong> (requires PHP 8.5+ on the host).
	</p>
  {#if form?.syncSuccess}
    <p class="flash">{form.syncSuccess}</p>
  {/if}
  {#if form?.syncError}
    <p class="flash error">{form.syncError}</p>
  {/if}
  <div class="inline-actions">
    <a class="button secondary" href="/preview" target="_blank" rel="noopener noreferrer">
      Preview site
    </a>
    <form method="POST" action="?/syncPurchases" use:enhance>
      <button type="submit" class="secondary">Sync Purchases</button>
    </form>
    <button type="button" onclick={startPublish} disabled={publishState?.running}>
      {publishState?.running ? "Publishing…" : "Publish all lists"}
    </button>
  </div>
</section>
