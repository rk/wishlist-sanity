<script lang="ts">
import "../app.css";
import favicon from "$lib/assets/favicon.svg";

let { children } = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Wishlist Sanity</title>
</svelte:head>

<div class="shell">
	<header class="site-header">
		<div>
			<h1><a href="/">Wishlist Sanity</a></h1>
			<p>Local wishlist admin. No auth, no cloud.</p>
		</div>
	</header>

	{@render children()}
</div>
