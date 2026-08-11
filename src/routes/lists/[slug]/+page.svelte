<script lang="ts">
import { enhance } from "$app/forms";
import AiInstructionPanel from "$lib/components/AiInstructionPanel.svelte";
import FtpPublishDialog from "$lib/components/FtpPublishDialog.svelte";
import { itemMatchesQuery } from "$lib/item-search";
import { displayPriceTier } from "$lib/pricing";
import { startPublishStream } from "$lib/publish-client";
import type { PublishDialogState } from "$lib/publish-stream";

let { data, form } = $props();
let publishState = $state<PublishDialogState | null>(null);
let publishAbort = $state<AbortController | null>(null);
let urlValue = $state("");
let searchQuery = $state("");
let addItemOpen = $state(false);
let showAddItemPanel = $derived(addItemOpen || Boolean(form?.addError));
let hasUrl = $derived(urlValue.trim().length > 0);
let visibleItems = $derived(
  data.items.filter((item) =>
    itemMatchesQuery(
      {
        title: item.title,
        description: item.description,
        notes: item.notes,
        price: item.price,
      },
      searchQuery,
    )
  ),
);
let listFlash = $derived.by(() => {
  if (form?.listSaveSuccess) {
    return { kind: "ok" as const, text: "List description saved." };
  }
  if (form?.listSaveError) {
    return { kind: "error" as const, text: form.listSaveError };
  }
  if (form?.addSuccess) return { kind: "ok" as const, text: "Item added." };
  if (form?.addError) return { kind: "error" as const, text: form.addError };
  if (form?.refreshSuccess) {
    return { kind: "ok" as const, text: "Item refreshed from URL." };
  }
  if (form?.refreshError) {
    return { kind: "error" as const, text: form.refreshError };
  }
  if (form?.deleteSuccess) {
    return { kind: "ok" as const, text: "Item deleted." };
  }
  if (form?.deleteError) {
    return { kind: "error" as const, text: form.deleteError };
  }
  return null;
});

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
	<div class="inline-actions">
		<a class="button secondary" href="/">← All lists</a>
	</div>

	<h2>{data.list.name}</h2>

	<form method="POST" action="?/updateList" use:enhance class="stack">
		<label>
			Description
			<textarea
				name="description"
				placeholder="Optional message for visitors on the published site"
				rows="3"
			>{data.list.description ?? ""}</textarea>
			<span class="muted">Shown above the filters when this list is selected on the published site.</span>
		</label>
		<div class="inline-actions">
			<button type="submit" class="secondary">Save description</button>
		</div>
	</form>

	{#if listFlash}
		<p class="flash" class:error={listFlash.kind === "error"}>{listFlash.text}</p>
	{/if}
</section>

<section class="panel stack">
	<div class="collapsible-header">
		<h3>Add item</h3>
		<button
			type="button"
			class="collapse-toggle secondary"
			aria-expanded={showAddItemPanel}
			aria-controls="add-item-panel"
			onclick={() => (addItemOpen = !addItemOpen)}
		>
			<span class="collapse-toggle-icon" aria-hidden="true">{showAddItemPanel ? "▲" : "▼"}</span>
			<span class="visually-hidden">{showAddItemPanel ? "Collapse" : "Expand"} add item form</span>
		</button>
	</div>

	{#if showAddItemPanel}
		<div id="add-item-panel" class="stack">
			<p class="muted">
				With a URL, only the link is required and other fields are optional. Without a URL, title,
				price, and how-to-buy are all required.
			</p>
			<form method="POST" action="?/addItem" use:enhance>
				<div class="stack">
					<label>
						URL
						<input
							name="url"
							type="url"
							bind:value={urlValue}
							placeholder="https://example.com/product"
						/>
						<span class="muted">Full URL required, including https://</span>
					</label>
					<label>
						Title
						<input
							name="title"
							required={!hasUrl}
							placeholder={hasUrl
								? "Optional — crawled from URL when left blank"
								: "Ceramic mug from the corner shop"}
						/>
					</label>
					<label>
						Price
						<input
							name="price"
							inputmode="decimal"
							required={!hasUrl}
							placeholder={hasUrl
								? "Optional — crawled from URL when left blank"
								: "29.99"}
						/>
					</label>
					<label>
						How to buy
						<textarea
							name="how_to_buy"
							required={!hasUrl}
							placeholder={hasUrl
								? "Optional buying instructions"
								: "Ask for the sage green one at Main Street Pottery"}
						></textarea>
					</label>
					<label>
						Notes
						<textarea name="notes" placeholder="Optional notes for visitors"></textarea>
					</label>
					<button type="submit">{hasUrl ? "Add and crawl" : "Add item"}</button>
				</div>
			</form>
		</div>
	{/if}
</section>

<AiInstructionPanel
  listSlug={data.list.slug}
  ready={data.ollama.ready}
  preferredModel={data.ollama.model}
/>

<section class="panel stack">
	<div class="list-items-header">
		<h3>Items</h3>
		<div class="list-items-header-actions">
			<div class="list-search">
				<label>
					Search
					<input
						class="list-search-input"
						type="search"
						bind:value={searchQuery}
						placeholder="Filter title, tier:$$, NOT mug"
					/>
				</label>
			</div>
			<a class="button secondary" href="/preview" target="_blank" rel="noopener noreferrer">
				Preview site
			</a>
			<button
				type="button"
				class="secondary"
				onclick={startPublish}
				disabled={publishState?.running}
			>
				{publishState?.running ? "Publishing…" : "Publish site"}
			</button>
		</div>
	</div>

	{#if data.items.length === 0}
		<p class="muted">Nothing on this list yet.</p>
	{:else if visibleItems.length === 0}
		<p class="muted">No items match your search.</p>
	{:else}
		<table class="item-table">
			<thead>
				<tr>
					<th>Item</th>
					<th>Weight</th>
					<th>Source</th>
					<th>Price</th>
					<th>Actions</th>
				</tr>
			</thead>
			<tbody>
				{#each visibleItems as item (item.id)}
					{@const priceTier = displayPriceTier(item.price)}
					<tr>
						<td>
							<strong>{item.title}</strong>
							{#if item.notes}
								<p class="muted">{item.notes}</p>
							{/if}
						</td>
						<td class="weight-cell">{item.weight}</td>
						<td>
							{#if item.url}
								<a href={item.url} target="_blank" rel="noopener noreferrer">Link</a>
							{:else}
								<span class="pill muted-pill">Instructions</span>
							{/if}
						</td>
						<td>
							{#if priceTier}
								<span class="pill">{priceTier}</span>
							{:else}
								<span class="pill muted-pill">Unpriced</span>
							{/if}
						</td>
						<td>
							<div class="inline-actions">
								<a class="button secondary" href="/lists/{data.list.slug}/items/{item.id}">Edit</a>
								{#if item.url}
									<form method="POST" action="?/refresh" use:enhance>
										<input type="hidden" name="item_id" value={item.id} />
										<button type="submit" class="secondary">Refresh</button>
									</form>
								{/if}
								<form
									method="POST"
									action="?/delete"
									use:enhance={({ cancel }) => {
										if (!confirm("Delete this item? This cannot be undone.")) {
											cancel();
										}
									}}
								>
									<input type="hidden" name="item_id" value={item.id} />
									<button type="submit" class="danger">Delete</button>
								</form>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</section>
