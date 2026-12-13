(function () {
  const { injectChrome, apiRequest, renderProductCard, bindQuickAddButtons, escapeHtml } = window.Kova;

  injectChrome('shop');

  const state = {
    category: 'All',
    search: '',
    sort: 'featured',
    categoriesLoaded: false,
  };

  const grid = document.getElementById('product-grid');
  const pillsContainer = document.getElementById('category-pills');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const resultsCount = document.getElementById('results-count');
  const clearBtn = document.getElementById('clear-filters');
  const statCatalogCount = document.getElementById('stat-catalog-count');

  const params = new URLSearchParams(window.location.search);
  if (params.get('category')) state.category = params.get('category');
  if (params.get('search')) {
    state.search = params.get('search');
    searchInput.value = state.search;
  }
  if (params.get('sort')) {
    state.sort = params.get('sort');
    sortSelect.value = state.sort;
  }

  function renderCategoryPills(categories) {
    const totalCount = categories.reduce((sum, c) => sum + c.count, 0);
    if (statCatalogCount) {
      statCatalogCount.textContent = `${totalCount} objects`;
    }

    const tabs = [
      `<button type="button" class="filter-btn ${state.category === 'All' ? 'active' : ''}" data-category="All">All <span class="filter-count">${totalCount}</span></button>`,
      ...categories.map(
        (c) =>
          `<button type="button" class="filter-btn ${state.category === c.name ? 'active' : ''}" data-category="${escapeHtml(
            c.name
          )}">${escapeHtml(c.name)} <span class="filter-count">${c.count}</span></button>`
      ),
    ];
    pillsContainer.innerHTML = tabs.join('');

    pillsContainer.querySelectorAll('[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.dataset.category;
        pillsContainer.querySelectorAll('.filter-btn').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        loadProducts();
      });
    });
  }

  async function loadProducts() {
    const query = new URLSearchParams();
    if (state.category && state.category !== 'All') query.set('category', state.category);
    if (state.search.trim()) query.set('search', state.search.trim());
    if (state.sort) query.set('sort', state.sort);

    const isFiltered = state.category !== 'All' || state.search.trim() !== '' || state.sort !== 'featured';
    clearBtn.style.display = isFiltered ? 'inline-flex' : 'none';

    try {
      const data = await apiRequest(`/api/products?${query.toString()}`);
      if (!state.categoriesLoaded) {
        renderCategoryPills(data.categories);
        state.categoriesLoaded = true;
      }

      const count = data.products.length;
      resultsCount.textContent =
        count === 1 ? '1 object' : `${count} objects`;

      if (count === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <h2>No matching objects</h2>
            <p>Clear your search query or choose another category</p>
            <button type="button" class="btn btn-outline" id="empty-reset">Show all objects</button>
          </div>
        `;
        const emptyReset = document.getElementById('empty-reset');
        if (emptyReset) emptyReset.addEventListener('click', resetFilters);
        return;
      }

      grid.innerHTML = data.products.map(renderProductCard).join('');
      bindQuickAddButtons(grid);
    } catch (err) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h2>Unable to load catalog</h2>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  function resetFilters() {
    state.category = 'All';
    state.search = '';
    state.sort = 'featured';
    searchInput.value = '';
    sortSelect.value = 'featured';
    pillsContainer.querySelectorAll('.filter-btn').forEach((p) => {
      p.classList.toggle('active', p.dataset.category === 'All');
    });
    loadProducts();
  }

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value;
      loadProducts();
    }, 180);
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    loadProducts();
  });

  clearBtn.addEventListener('click', resetFilters);

  loadProducts();
})();
