(function () {
  const TOKEN_KEY = 'kova_auth_token';
  const USER_KEY = 'kova_auth_user';
  const GUEST_CART_KEY = 'kova_guest_cart';
  const FREE_SHIPPING_THRESHOLD = 120;
  const FLAT_SHIPPING_FEE = 12;
  const TAX_RATE = 0.08;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCurrency(amount) {
    return `$${Number(amount || 0).toFixed(2)}`;
  }

  function formatDate(dateString) {
    if (!dateString) return '';
    const normalized = dateString.includes('T') ? dateString : dateString.replace(' ', 'T') + 'Z';
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function apiRequest(url, options = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && token && !url.includes('/api/auth/login')) {
        clearSession();
        updateHeaderState();
      }
      const err = new Error(data.error || `Request failed (${response.status})`);
      err.status = response.status;
      throw err;
    }
    return data;
  }

  // ==================== GUEST CART HELPERS ====================

  function getGuestCartRaw() {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function setGuestCartRaw(items) {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  }

  function computeSummary(items) {
    const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = Number(items.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2));
    const shipping =
      subtotal === 0 ? 0 : subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
    const tax = Number((subtotal * TAX_RATE).toFixed(2));
    const total = Number((subtotal + shipping + tax).toFixed(2));
    const freeShippingRemaining = Math.max(0, Number((FREE_SHIPPING_THRESHOLD - subtotal).toFixed(2)));
    return {
      itemCount,
      subtotal,
      shipping,
      tax,
      total,
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      freeShippingRemaining,
    };
  }

  async function getCart() {
    if (getToken()) {
      return apiRequest('/api/cart');
    }
    const raw = getGuestCartRaw();
    if (raw.length === 0) {
      return { items: [], summary: computeSummary([]) };
    }
    // Hydrate guest cart items with live product prices & stock from backend
    const { products } = await apiRequest('/api/products');
    const byId = new Map(products.map((p) => [p.id, p]));
    const hydrated = [];
    const cleanedRaw = [];

    for (const entry of raw) {
      const product = byId.get(Number(entry.productId));
      if (!product || product.stock <= 0) continue;
      const qty = Math.min(product.stock, Math.max(1, Math.floor(Number(entry.quantity) || 1)));
      cleanedRaw.push({ productId: product.id, quantity: qty });
      hydrated.push({
        productId: product.id,
        quantity: qty,
        name: product.name,
        slug: product.slug,
        category: product.category,
        price: product.price,
        stock: product.stock,
        imageUrl: product.imageUrl,
        lineTotal: Number((product.price * qty).toFixed(2)),
      });
    }
    setGuestCartRaw(cleanedRaw);
    return { items: hydrated, summary: computeSummary(hydrated) };
  }

  async function addToCart(productId, quantity = 1) {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    if (getToken()) {
      const cart = await apiRequest('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ productId: Number(productId), quantity: qty }),
      });
      setCartBadge(cart.summary.itemCount);
      return cart;
    }

    const { product } = await apiRequest(`/api/products/${productId}`);
    if (product.stock <= 0) {
      throw new Error(`${product.name} is currently out of stock.`);
    }
    const raw = getGuestCartRaw();
    const existing = raw.find((i) => Number(i.productId) === product.id);
    const nextQty = (existing ? existing.quantity : 0) + qty;
    if (nextQty > product.stock) {
      throw new Error(`Only ${product.stock} unit(s) of ${product.name} available in stock.`);
    }
    if (existing) {
      existing.quantity = nextQty;
    } else {
      raw.push({ productId: product.id, quantity: nextQty });
    }
    setGuestCartRaw(raw);
    const cart = await getCart();
    setCartBadge(cart.summary.itemCount);
    return cart;
  }

  async function updateCartQuantity(productId, quantity) {
    const qty = Math.floor(Number(quantity));
    if (getToken()) {
      const cart = await apiRequest(`/api/cart/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: qty }),
      });
      setCartBadge(cart.summary.itemCount);
      return cart;
    }

    let raw = getGuestCartRaw();
    if (qty <= 0) {
      raw = raw.filter((i) => Number(i.productId) !== Number(productId));
    } else {
      const { product } = await apiRequest(`/api/products/${productId}`);
      if (qty > product.stock) {
        throw new Error(`Only ${product.stock} unit(s) available.`);
      }
      const existing = raw.find((i) => Number(i.productId) === Number(productId));
      if (existing) {
        existing.quantity = qty;
      } else {
        raw.push({ productId: Number(productId), quantity: qty });
      }
    }
    setGuestCartRaw(raw);
    const cart = await getCart();
    setCartBadge(cart.summary.itemCount);
    return cart;
  }

  async function removeFromCart(productId) {
    if (getToken()) {
      const cart = await apiRequest(`/api/cart/${productId}`, { method: 'DELETE' });
      setCartBadge(cart.summary.itemCount);
      return cart;
    }
    const raw = getGuestCartRaw().filter((i) => Number(i.productId) !== Number(productId));
    setGuestCartRaw(raw);
    const cart = await getCart();
    setCartBadge(cart.summary.itemCount);
    return cart;
  }

  async function syncGuestCartOnAuth() {
    const raw = getGuestCartRaw();
    if (raw.length > 0 && getToken()) {
      const cart = await apiRequest('/api/cart/sync', {
        method: 'POST',
        body: JSON.stringify({ items: raw }),
      });
      localStorage.removeItem(GUEST_CART_KEY);
      setCartBadge(cart.summary.itemCount);
      return cart;
    }
    return refreshCartBadge();
  }

  // ==================== UI HELPERS ====================

  function showToast(message, type = 'default') {
    let stack = document.getElementById('toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'toast-stack';
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type !== 'default' ? type : ''}`;
    toast.textContent = message;
    stack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3000);
  }

  function renderStockBadge(stock) {
    if (stock <= 0) {
      return '<span class="stock-badge out-of-stock"><span class="stock-dot"></span>Out of stock</span>';
    }
    if (stock <= 5) {
      return `<span class="stock-badge low-stock"><span class="stock-dot"></span>Only ${stock} left</span>`;
    }
    return `<span class="stock-badge in-stock"><span class="stock-dot"></span>In stock (${stock})</span>`;
  }

  function renderProductCard(product) {
    const disabled = product.stock <= 0 ? 'disabled' : '';
    const btnLabel = product.stock <= 0 ? 'Sold out' : 'Add to cart';
    return `
      <article class="product-card">
        <a class="product-thumb" href="/product.html?id=${product.id}">
          <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" loading="lazy" />
          ${renderStockBadge(product.stock)}
        </a>
        <div class="product-body">
          <div class="product-meta-top">
            <span>${escapeHtml(product.category)}</span>
            <span class="rating-pill" title="Customer rating">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/>
              </svg>
              ${product.rating.toFixed(1)} (${product.reviewCount})
            </span>
          </div>
          <h3 class="product-title">
            <a href="/product.html?id=${product.id}">${escapeHtml(product.name)}</a>
          </h3>
          <p class="product-desc">${escapeHtml(product.shortDescription)}</p>
          <div class="product-footer">
            <span class="price">${formatCurrency(product.price)}</span>
            <button class="btn btn-primary btn-sm" data-quick-add="${product.id}" ${disabled}>
              ${btnLabel}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function setCartBadge(count) {
    const badge = document.getElementById('nav-cart-badge');
    if (!badge) return;
    badge.textContent = String(count);
    badge.classList.toggle('empty', count === 0);
  }

  async function refreshCartBadge() {
    try {
      const cart = await getCart();
      setCartBadge(cart.summary.itemCount);
      return cart;
    } catch {
      setCartBadge(0);
      return null;
    }
  }

  function updateHeaderState() {
    const user = getUser();
    const accountEl = document.getElementById('nav-account-label');
    if (accountEl) {
      accountEl.textContent = user ? user.name.split(' ')[0] : 'Sign in';
    }
    const authTrigger = document.getElementById('nav-auth-trigger');
    if (authTrigger) {
      authTrigger.setAttribute('href', '/account.html');
    }
  }

  function injectChrome(activePage) {
    const headerHost = document.getElementById('site-header');
    if (headerHost) {
      const user = getUser();
      headerHost.className = 'site-header';
      headerHost.innerHTML = `
        <div class="container header-inner">
          <a href="/" class="brand">
            <span class="brand-mark">K</span>
            <span>Kova Goods</span>
            <span class="brand-tag">/ Objects for Work</span>
          </a>
          <nav class="nav-links" aria-label="Primary navigation">
            <a href="/" class="nav-link ${activePage === 'shop' ? 'active' : ''}">Shop</a>
            <a href="/cart.html" class="nav-link ${activePage === 'cart' ? 'active' : ''}">
              Cart <span id="nav-cart-badge" class="cart-badge empty">0</span>
            </a>
            <a href="/account.html" id="nav-auth-trigger" class="nav-link ${activePage === 'account' ? 'active' : ''}">
              <span id="nav-account-label">${user ? escapeHtml(user.name.split(' ')[0]) : 'Sign in'}</span>
            </a>
          </nav>
        </div>
      `;
    }

    const footerHost = document.getElementById('site-footer');
    if (footerHost) {
      footerHost.className = 'site-footer';
      footerHost.innerHTML = `
        <div class="container footer-inner">
          <div>
            <strong>Kova Goods</strong> &mdash; Full-Stack E-commerce Store (Express + Node SQLite)
          </div>
          <div class="footer-links">
            <a href="/">Catalog</a>
            <a href="/cart.html">Cart &amp; Checkout</a>
            <a href="/account.html">Account &amp; Orders</a>
          </div>
        </div>
      `;
    }

    injectAuthModal();
    refreshCartBadge();
  }

  // ==================== AUTH MODAL ====================

  let authModalCallback = null;

  function injectAuthModal() {
    if (document.getElementById('auth-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'auth-modal';
    modal.className = 'modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header">
          <h2 id="auth-modal-title">Sign in to Kova Goods</h2>
          <button type="button" class="modal-close" id="auth-modal-close" aria-label="Close">&times;</button>
        </div>
        <div class="tabs">
          <button type="button" class="tab-btn active" data-auth-tab="login">Sign in</button>
          <button type="button" class="tab-btn" data-auth-tab="register">Create account</button>
        </div>
        <div class="demo-box" id="modal-demo-box">
          <div class="demo-box-text">
            <strong>Demo account:</strong> <code>demo@kovagoods.com</code> / <code>DemoPass123!</code>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="modal-fill-demo">Fill demo</button>
        </div>
        <div id="auth-modal-error" class="form-error" style="display:none;"></div>
        <form id="auth-modal-form" class="form-grid">
          <div class="form-group full" id="modal-name-group" style="display:none;">
            <label for="modal-name">Full name</label>
            <input id="modal-name" class="input" type="text" placeholder="Alex Rivera" autocomplete="name" />
          </div>
          <div class="form-group full">
            <label for="modal-email">Email address</label>
            <input id="modal-email" class="input" type="email" required placeholder="you@example.com" autocomplete="email" />
          </div>
          <div class="form-group full">
            <label for="modal-password">Password</label>
            <input id="modal-password" class="input" type="password" required minlength="6" placeholder="At least 6 characters" autocomplete="current-password" />
          </div>
          <div class="form-group full">
            <button type="submit" id="auth-modal-submit" class="btn btn-primary btn-block">Sign in</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    let mode = 'login';
    const form = modal.querySelector('#auth-modal-form');
    const errorEl = modal.querySelector('#auth-modal-error');
    const nameGroup = modal.querySelector('#modal-name-group');
    const nameInput = modal.querySelector('#modal-name');
    const emailInput = modal.querySelector('#modal-email');
    const passInput = modal.querySelector('#modal-password');
    const submitBtn = modal.querySelector('#auth-modal-submit');
    const titleEl = modal.querySelector('#auth-modal-title');
    const demoBox = modal.querySelector('#modal-demo-box');

    function setMode(nextMode) {
      mode = nextMode;
      errorEl.style.display = 'none';
      modal.querySelectorAll('[data-auth-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.authTab === mode);
      });
      if (mode === 'register') {
        nameGroup.style.display = 'flex';
        nameInput.required = true;
        demoBox.style.display = 'none';
        titleEl.textContent = 'Create your account';
        submitBtn.textContent = 'Create account';
      } else {
        nameGroup.style.display = 'none';
        nameInput.required = false;
        demoBox.style.display = 'flex';
        titleEl.textContent = 'Sign in to Kova Goods';
        submitBtn.textContent = 'Sign in';
      }
    }

    modal.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.authTab));
    });

    modal.querySelector('#modal-fill-demo').addEventListener('click', () => {
      setMode('login');
      emailInput.value = 'demo@kovagoods.com';
      passInput.value = 'DemoPass123!';
    });

    modal.querySelector('#auth-modal-close').addEventListener('click', closeAuthModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeAuthModal();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorEl.style.display = 'none';
      submitBtn.disabled = true;
      try {
        const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
        const payload =
          mode === 'register'
            ? { name: nameInput.value.trim(), email: emailInput.value.trim(), password: passInput.value }
            : { email: emailInput.value.trim(), password: passInput.value };
        const res = await apiRequest(endpoint, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSession(res.token, res.user);
        await syncGuestCartOnAuth();
        updateHeaderState();
        closeAuthModal();
        showToast(`Welcome, ${res.user.name}!`, 'success');
        if (typeof authModalCallback === 'function') {
          const cb = authModalCallback;
          authModalCallback = null;
          cb(res.user);
        }
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  function openAuthModal(onSuccess) {
    authModalCallback = onSuccess || null;
    const modal = document.getElementById('auth-modal');
    if (modal) modal.classList.add('open');
  }

  function closeAuthModal() {
    const modal = document.getElementById('auth-modal');
    if (modal) modal.classList.remove('open');
  }

  function bindQuickAddButtons(container) {
    container.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const productId = Number(btn.dataset.quickAdd);
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Adding...';
        try {
          await addToCart(productId, 1);
          showToast('Added to cart', 'success');
          btn.textContent = 'Added';
          setTimeout(() => {
            btn.textContent = originalText;
            btn.disabled = false;
          }, 800);
        } catch (err) {
          showToast(err.message, 'error');
          btn.textContent = originalText;
          btn.disabled = false;
        }
      });
    });
  }

  window.Kova = {
    escapeHtml,
    formatCurrency,
    formatDate,
    getToken,
    getUser,
    setSession,
    clearSession,
    apiRequest,
    getCart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    syncGuestCartOnAuth,
    refreshCartBadge,
    setCartBadge,
    showToast,
    renderStockBadge,
    renderProductCard,
    injectChrome,
    updateHeaderState,
    openAuthModal,
    closeAuthModal,
    bindQuickAddButtons,
  };
})();
