(() => {
	document.addEventListener('click', async (event) => {
		const button = event.target.closest('.purchase-button');
		if (!button || button.disabled) return;

		const itemId = button.dataset.itemId;
		const title = button.dataset.itemTitle ?? '';
		if (!itemId) return;

		const card = button.closest('.item-card');
		let errorEl = card?.querySelector('.purchase-error');

		button.disabled = true;
		if (errorEl) errorEl.hidden = true;

		try {
			const body = new FormData();
			body.set('item_id', itemId);
			if (title) body.set('title', title);

			const response = await fetch('./purchase.php', {
				method: 'POST',
				body,
			});

			const result = await response.json().catch(() => null);
			if (!response.ok || !result?.ok) {
				throw new Error(result?.error ?? 'Purchase failed');
			}

			button.textContent = 'Thanks!';
			document.dispatchEvent(
				new CustomEvent('wishlist:purchased', { detail: { itemId } }),
			);
		} catch (error) {
			button.disabled = false;
			if (card) {
				if (!errorEl) {
					errorEl = document.createElement('p');
					errorEl.className = 'purchase-error';
					button.insertAdjacentElement('afterend', errorEl);
				}
				errorEl.textContent =
					error instanceof Error ? error.message : 'Purchase failed';
				errorEl.hidden = false;
			}
		}
	});
})();
