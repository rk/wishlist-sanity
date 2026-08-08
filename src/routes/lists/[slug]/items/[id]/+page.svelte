<script lang="ts">
import { enhance } from "$app/forms";

let { data, form } = $props();
</script>

<section class="panel stack">
	<div class="inline-actions">
		<a class="button secondary" href="/lists/{data.list.slug}">← Back to {data.list.name}</a>
	</div>

	<h2>Edit item</h2>

	{#if form?.saveError}
		<p class="flash error">{form.saveError}</p>
	{/if}
	{#if form?.refreshSuccess}
		<p class="flash">Item refreshed from URL.</p>
	{/if}
	{#if form?.refreshError}
		<p class="flash error">{form.refreshError}</p>
	{/if}

	<form method="POST" action="?/save" use:enhance>
		<div class="stack">
			<label>
				Title
				<textarea name="title" required rows="3">{data.item.title}</textarea>
			</label>

			<label>
				Weight
				<input
					name="weight"
					type="number"
					step="1"
					value={data.item.weight}
				/>
				<span class="muted">Lower numbers appear first. Use negative values to promote an item.</span>
			</label>

			<label>
				URL
				<input name="url" type="url" value={data.item.url ?? ''} placeholder="Optional if instructions are provided" />
			</label>

			<label>
				How to buy
				<textarea name="how_to_buy" placeholder="Required if no URL is provided">{data.item.how_to_buy ?? ''}</textarea>
			</label>

			<label>
				Description
				<textarea name="description">{data.item.description ?? ''}</textarea>
			</label>

			<label>
				Image URL
				<input name="image_url" type="url" value={data.item.image_url ?? ''} />
			</label>

			<label>
				Price
				<input
					name="price"
					inputmode="decimal"
					value={data.item.price ?? ''}
					placeholder="Used to derive $, $$, $$$, $$$$"
				/>
			</label>

			<label>
				Notes
				<textarea name="notes">{data.item.notes ?? ''}</textarea>
			</label>

			<label class="inline-actions">
				<input type="checkbox" name="purchased" checked={Boolean(data.item.purchased)} />
				<span>Mark as purchased (hidden from published site)</span>
			</label>

			{#if data.item.purchased_at}
				<p class="muted">Purchased at: {data.item.purchased_at}</p>
			{/if}

			<div class="inline-actions">
				<button type="submit">Save changes</button>
				{#if data.item.url}
					<button formaction="?/refresh" formmethod="POST" class="secondary">Refresh from URL</button>
				{/if}
			</div>
		</div>
	</form>
</section>
