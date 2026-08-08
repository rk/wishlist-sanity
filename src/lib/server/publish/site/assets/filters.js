(() => {
	const listFilter = document.querySelector('#list-filter');
	const tierFilter = document.querySelector('#tier-filter');
	const cards = [...document.querySelectorAll('.item-card')];
	const empty = document.querySelector('#empty-state');

	function applyFilters() {
		const list = listFilter?.value ?? 'all';
		const tier = tierFilter?.value ?? 'all';
		let visible = 0;

		for (const card of cards) {
			const matchesList = list === 'all' || card.dataset.list === list;
			const matchesTier = tier === 'all' || card.dataset.tier === tier;
			const show = matchesList && matchesTier;
			card.hidden = !show;
			if (show) visible += 1;
		}

		if (empty) {
			empty.hidden = visible !== 0;
		}
	}

	listFilter?.addEventListener('change', applyFilters);
	tierFilter?.addEventListener('change', applyFilters);
	applyFilters();
})();
