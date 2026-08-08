(() => {
	const listFilter = document.querySelector('#list-filter');
	const tierFilter = document.querySelector('#tier-filter');
	const cards = [...document.querySelectorAll('.item-card')];
	const empty = document.querySelector('#empty-state');
	const descriptions = document.querySelector('#list-descriptions');
	const speechBlocks = [...document.querySelectorAll('.list-speech')];

	function getValidListSlugs() {
		if (!listFilter) return [];
		return [...listFilter.options].map((option) => option.value);
	}

	function getListFromUrl() {
		const slug = new URLSearchParams(location.search).get('list');
		if (!slug) return null;
		return getValidListSlugs().includes(slug) ? slug : null;
	}

	function syncUrl(listSlug, { replace = false } = {}) {
		const url = new URL(location.href);
		url.searchParams.set('list', listSlug);
		const method = replace ? 'replaceState' : 'pushState';
		history[method](null, '', url);
	}

	function applyListDescription(list) {
		let visible = 0;

		for (const block of speechBlocks) {
			const show = block.dataset.list === list;
			block.hidden = !show;
			if (show) visible += 1;
		}

		if (descriptions) {
			descriptions.hidden = visible === 0;
		}
	}

	function applyFilters() {
		const list = listFilter?.value;
		const tier = tierFilter?.value ?? 'all';
		if (!list) return;

		let visible = 0;

		for (const card of cards) {
			const matchesList = card.dataset.list === list;
			const matchesTier = tier === 'all' || card.dataset.tier === tier;
			const show = matchesList && matchesTier;
			card.hidden = !show;
			if (show) visible += 1;
		}

		if (empty) {
			empty.hidden = visible !== 0;
		}

		applyListDescription(list);
	}

	function setList(listSlug, { syncUrl: shouldSyncUrl = false, replace = false } = {}) {
		if (!listFilter || !listSlug) return;
		listFilter.value = listSlug;
		applyFilters();
		if (shouldSyncUrl) {
			syncUrl(listSlug, { replace });
		}
	}

	function initListSelection() {
		const slugs = getValidListSlugs();
		if (slugs.length === 0) return;

		const firstSlug = slugs[0];
		const fromUrl = getListFromUrl();
		const list = fromUrl ?? firstSlug;
		const shouldSyncUrl = !fromUrl || fromUrl !== list;
		setList(list, { syncUrl: shouldSyncUrl, replace: true });
	}

	listFilter?.addEventListener('change', () => {
		setList(listFilter.value, { syncUrl: true });
	});
	tierFilter?.addEventListener('change', applyFilters);
	window.addEventListener('popstate', () => {
		const slugs = getValidListSlugs();
		if (slugs.length === 0) return;
		const list = getListFromUrl() ?? slugs[0];
		setList(list, { syncUrl: false });
	});

	initListSelection();
})();
