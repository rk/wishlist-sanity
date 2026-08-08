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
	<div class="inline-actions">
		<a class="button secondary" href="/">← All lists</a>
	</div>

	<h2>{data.list.name}</h2>
	{#if data.list.description}
		<p class="muted">{data.list.description}</p>
	{/if}

	{#if form?.urlSuccess}
		<p class="flash">URL item added.</p>
	{/if}
	{#if form?.urlError}
		<p class="flash error">{form.urlError}</p>
	{/if}
	{#if form?.instructionSuccess}
		<p class="flash">Instruction item added.</p>
	{/if}
	{#if form?.instructionError}
		<p class="flash error">{form.instructionError}</p>
	{/if}
	{#if form?.refreshSuccess}
		<p class="flash">Item refreshed from URL.</p>
	{/if}
	{#if form?.refreshError}
		<p class="flash error">{form.refreshError}</p>
	{/if}
	{#if form?.deleteSuccess}
		<p class="flash">Item deleted.</p>
	{/if}
</section>

<section class="panel stack">
  <h3>Add from URL</h3>
  <form method="POST" action="?/addUrl" use:enhance>
    <div class="stack">
      <label>
				URL
				<input name="url" type="url" placeholder="https://example.com/product" required />
			</label>
      <label>
				Notes
				<textarea name="notes" placeholder="Optional notes for visitors"></textarea>
			</label>
      <button type="submit">Add and crawl</button>
    </div>
  </form>
</section>

<section class="panel stack">
  <h3>Add with instructions</h3>
  <form method="POST" action="?/addInstruction" use:enhance>
    <div class="stack">
      <label>
				Title
				<input name="title" required placeholder="Ceramic mug from the corner shop" />
			</label>
      <label>
				How to buy
				<textarea
					name="how_to_buy"
					required
					placeholder="Ask for the sage green one at Main Street Pottery, usually near the window display."
				></textarea>
			</label>
      <label>
				Price (optional)
				<input name="price" inputmode="decimal" placeholder="29.99" />
			</label>
      <label>
				Notes
				<textarea name="notes" placeholder="Optional notes for visitors"></textarea>
			</label>
      <button type="submit">Add item</button>
    </div>
  </form>
</section>

<section class="panel stack">
	<div class="inline-actions">
		<h3>Items</h3>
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

	{#if data.items.length === 0}
		<p class="muted">Nothing on this list yet.</p>
	{:else}
		<table class="item-table">
			<thead>
				<tr>
					<th>Item</th>
					<th>Weight</th>
					<th>Source</th>
					<th>Price</th>
					<th>Status</th>
					<th>Actions</th>
				</tr>
			</thead>
			<tbody>
				{#each data.items as item (item.id)}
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
							{#if item.price_tier}
								<span class="pill">{item.price_tier}</span>
							{:else}
								<span class="pill muted-pill">Unpriced</span>
							{/if}
						</td>
						<td>
							{#if item.purchased}
								Purchased
								{#if item.purchased_at}
									<p class="muted">{item.purchased_at}</p>
								{/if}
							{:else}
								Open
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
								<form method="POST" action="?/delete" use:enhance>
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
