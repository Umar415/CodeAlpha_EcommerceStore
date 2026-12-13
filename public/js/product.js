(function () {
  const {
    injectChrome,
    apiRequest,
    addToCart,
    showToast,
    formatCurrency,
    renderStockBadge,
    renderProductCard,
    bindQuickAddButtons,
    escapeHtml,
  } = window.Kova;

  injectChrome('shop');

  const root = document.getElementById('product-detail-root');
  const crumbCategory = document.getElementById('crumb-category');
  const crumbName = document.getElementById('crumb-name');
  const relatedSection = document.getElementById('related-section');
  const relatedGrid = document.getElementById('related-grid');

  const params = new URLSearchParams(window.location.search);
  const productId = params.get('id');

  if (!productId) {
    root.innerHTML = `
      <div class="empty-state">
        <h2>No product specified</h2>
        <p>Browse our catalog to explore available hardware and workspace goods.</p>
        <a href="/" class="btn btn-primary">Return to shop</a>
      </div>
    `;
    return;
  }

  async function loadProduct() {
    try {
      const { product, related } = await apiRequest(`/api/products/${encodeURIComponent(productId)}`);
      document.title = `${product.name} — Kova Goods`;
      crumbCategory.textContent = product.category;
      crumbCategory.href = `/?category=${encodeURIComponent(product.category)}`;
      crumbName.textContent = product.name;

      let selectedQty = 1;
      const outOfStock = product.stock <= 0;

      const specsEntries = Object.entries(product.specs || {});
      const specsHtml = specsEntries
        .map(
          ([k, v]) => `
            <div class="spec-row">
              <span class="spec-key">${escapeHtml(k)}</span>
              <span class="spec-val">${escapeHtml(v)}</span>
            </div>
          `
        )
        .join('');

      root.innerHTML = `
        <div class="detail-grid">
          <div class="detail-visual">
            <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" />
          </div>
          <div class="detail-info">
            <div class="detail-category">${escapeHtml(product.category)}</div>
            <h1>${escapeHtml(product.name)}</h1>
            <div class="detail-price-row">
              <span class="detail-price">${formatCurrency(product.price)}</span>
              ${renderStockBadge(product.stock)}
              <span class="rating-pill">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/>
                </svg>
                ${product.rating.toFixed(1)} (${product.reviewCount} reviews)
              </span>
            </div>
            <p class="detail-description">${escapeHtml(product.description)}</p>

            <div class="purchase-controls">
              <div class="qty-stepper" aria-label="Quantity selector">
                <button type="button" id="qty-dec" ${outOfStock ? 'disabled' : ''} aria-label="Decrease quantity">&minus;</button>
                <span id="qty-value">${outOfStock ? 0 : 1}</span>
                <button type="button" id="qty-inc" ${outOfStock ? 'disabled' : ''} aria-label="Increase quantity">+</button>
              </div>
              <button type="button" id="btn-add-cart" class="btn btn-primary btn-lg" ${outOfStock ? 'disabled' : ''}>
                ${outOfStock ? 'Out of stock' : 'Add to cart'}
              </button>
              <button type="button" id="btn-buy-now" class="btn btn-accent btn-lg" ${outOfStock ? 'disabled' : ''}>
                Buy now
              </button>
            </div>

            <div class="form-notice" style="margin-bottom: 18px;">
              Free standard shipping on orders over <strong>$120</strong>. Ships within 24 hours from Portland, OR.
            </div>

            <div class="specs-block">
              <h2>Technical Specifications</h2>
              <div class="specs-list">${specsHtml}</div>
            </div>
          </div>
        </div>
      `;

      const qtyValue = document.getElementById('qty-value');
      const qtyDec = document.getElementById('qty-dec');
      const qtyInc = document.getElementById('qty-inc');
      const addBtn = document.getElementById('btn-add-cart');
      const buyBtn = document.getElementById('btn-buy-now');

      if (!outOfStock) {
        qtyDec.addEventListener('click', () => {
          if (selectedQty > 1) {
            selectedQty -= 1;
            qtyValue.textContent = String(selectedQty);
          }
        });

        qtyInc.addEventListener('click', () => {
          if (selectedQty < product.stock) {
            selectedQty += 1;
            qtyValue.textContent = String(selectedQty);
          } else {
            showToast(`Maximum available stock is ${product.stock}`, 'error');
          }
        });

        addBtn.addEventListener('click', async () => {
          addBtn.disabled = true;
          addBtn.textContent = 'Adding...';
          try {
            await addToCart(product.id, selectedQty);
            showToast(`Added ${selectedQty} × ${product.name} to cart`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          } finally {
            addBtn.disabled = false;
            addBtn.textContent = 'Add to cart';
          }
        });

        buyBtn.addEventListener('click', async () => {
          buyBtn.disabled = true;
          try {
            await addToCart(product.id, selectedQty);
            window.location.href = '/cart.html';
          } catch (err) {
            showToast(err.message, 'error');
            buyBtn.disabled = false;
          }
        });
      }

      if (related && related.length > 0) {
        relatedSection.style.display = 'block';
        relatedGrid.innerHTML = related.map(renderProductCard).join('');
        bindQuickAddButtons(relatedGrid);
      }
    } catch (err) {
      root.innerHTML = `
        <div class="empty-state">
          <h2>Product not found</h2>
          <p>${escapeHtml(err.message)}</p>
          <a href="/" class="btn btn-primary">Back to catalog</a>
        </div>
      `;
    }
  }

  loadProduct();
})();
