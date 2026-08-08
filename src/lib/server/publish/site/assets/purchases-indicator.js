(() => {
	const toggle = document.querySelector('#indicate-purchases');
	const cards = [...document.querySelectorAll('.item-card')];
	const purchasedIds = new Set();
	let loaded = false;

	function parsePurchaseIds(text) {
		for (const line of text.split('\n')) {
			const trimmed = line.trim();
			if (!trimmed) continue;

			try {
				const record = JSON.parse(trimmed);
				const itemId = Number(record.item_id);
				if (Number.isInteger(itemId) && itemId > 0) {
					purchasedIds.add(String(itemId));
				}
			} catch {
				// ignore malformed lines
			}
		}
	}

	async function loadPurchases() {
		if (loaded) return;

		try {
			const response = await fetch('./purchases.jsonl', { cache: 'no-store' });
			if (response.ok) {
				parsePurchaseIds(await response.text());
			}
		} catch {
			// purchases.jsonl may not exist yet
		}

		loaded = true;
	}

	function applyIndicators() {
		for (const card of cards) {
			const itemId = card.dataset.itemId;
			card.classList.toggle('is-purchased', itemId != null && purchasedIds.has(itemId));
		}
	}

	function clearIndicators() {
		for (const card of cards) {
			card.classList.remove('is-purchased');
		}
	}

	async function setIndicating(enabled) {
		document.body.classList.toggle('indicate-purchases', enabled);

		if (enabled) {
			await loadPurchases();
			applyIndicators();
			return;
		}

		clearIndicators();
	}

	toggle?.addEventListener('change', () => {
		setIndicating(toggle.checked);
	});

	document.addEventListener('wishlist:purchased', (event) => {
		const itemId = event.detail?.itemId;
		if (!itemId) return;

		purchasedIds.add(String(itemId));
		if (document.body.classList.contains('indicate-purchases')) {
			const card = document.querySelector(`.item-card[data-item-id="${itemId}"]`);
			card?.classList.add('is-purchased');
		}
	});
})();
