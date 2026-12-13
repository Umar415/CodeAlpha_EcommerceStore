(function () {
  const {
    injectChrome,
    apiRequest,
    getToken,
    setSession,
    clearSession,
    syncGuestCartOnAuth,
    refreshCartBadge,
    updateHeaderState,
    showToast,
    formatCurrency,
    formatDate,
    escapeHtml,
  } = window.Kova;

  injectChrome('account');

  const root = document.getElementById('account-root');

  async function init() {
    if (!getToken()) {
      renderAuthView('login');
      return;
    }

    try {
      const [meData, ordersData] = await Promise.all([
        apiRequest('/api/auth/me'),
        apiRequest('/api/orders'),
      ]);
      renderProfileView(meData.user, meData.stats, ordersData.orders);
    } catch {
      clearSession();
      updateHeaderState();
      renderAuthView('login');
    }
  }

  function renderAuthView(initialMode = 'login') {
    let mode = initialMode;

    root.innerHTML = `
      <div class="auth-card panel">
        <h1 style="margin:0 0 8px; font-family:var(--font-display); font-size:28px; line-height:32px; font-weight:400;" id="auth-heading">
          Sign in
        </h1>
        <p style="margin:0 0 20px; color:var(--text-secondary); font-size:14px;" id="auth-sub">
          Access your saved cart, profile, and order history
        </p>

        <div class="tabs">
          <button type="button" class="tab-btn active" data-page-tab="login">Sign in</button>
          <button type="button" class="tab-btn" data-page-tab="register">Create account</button>
        </div>

        <div class="demo-box" id="page-demo-box">
          <div class="demo-box-text">
            Demo account: <code>demo@kovagoods.com</code> / <code>DemoPass123!</code>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="page-fill-demo">Fill demo</button>
        </div>

        <div id="page-auth-error" class="form-error" style="display:none;"></div>

        <form id="page-auth-form" class="form-grid">
          <div class="form-group full" id="page-name-group" style="display:none;">
            <label for="page-name">Full name</label>
            <input id="page-name" class="input" type="text" placeholder="Alex Rivera" autocomplete="name" />
          </div>
          <div class="form-group full">
            <label for="page-email">Email address</label>
            <input id="page-email" class="input" type="email" required placeholder="you@example.com" autocomplete="email" />
          </div>
          <div class="form-group full">
            <label for="page-password">Password</label>
            <input id="page-password" class="input" type="password" required minlength="6" placeholder="At least 6 characters" autocomplete="current-password" />
          </div>
          <div class="form-group full" style="margin-top:4px;">
            <button type="submit" id="page-auth-submit" class="btn btn-primary btn-lg btn-block">
              Sign in
            </button>
          </div>
        </form>
      </div>
    `;

    const heading = document.getElementById('auth-heading');
    const nameGroup = document.getElementById('page-name-group');
    const nameInput = document.getElementById('page-name');
    const emailInput = document.getElementById('page-email');
    const passInput = document.getElementById('page-password');
    const demoBox = document.getElementById('page-demo-box');
    const errBox = document.getElementById('page-auth-error');
    const submitBtn = document.getElementById('page-auth-submit');

    function setMode(nextMode) {
      mode = nextMode;
      errBox.style.display = 'none';
      root.querySelectorAll('[data-page-tab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.pageTab === mode);
      });
      if (mode === 'register') {
        heading.textContent = 'Create account';
        nameGroup.style.display = 'flex';
        nameInput.required = true;
        demoBox.style.display = 'none';
        submitBtn.textContent = 'Create account';
      } else {
        heading.textContent = 'Sign in';
        nameGroup.style.display = 'none';
        nameInput.required = false;
        demoBox.style.display = 'flex';
        submitBtn.textContent = 'Sign in';
      }
    }

    root.querySelectorAll('[data-page-tab]').forEach((b) => {
      b.addEventListener('click', () => setMode(b.dataset.pageTab));
    });

    document.getElementById('page-fill-demo').addEventListener('click', () => {
      setMode('login');
      emailInput.value = 'demo@kovagoods.com';
      passInput.value = 'DemoPass123!';
    });

    document.getElementById('page-auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      submitBtn.disabled = true;
      try {
        const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
        const payload =
          mode === 'register'
            ? {
                name: nameInput.value.trim(),
                email: emailInput.value.trim(),
                password: passInput.value,
              }
            : {
                email: emailInput.value.trim(),
                password: passInput.value,
              };
        const res = await apiRequest(endpoint, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSession(res.token, res.user);
        await syncGuestCartOnAuth();
        updateHeaderState();
        showToast(`Signed in as ${res.user.name}`, 'success');
        init();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
        submitBtn.disabled = false;
      }
    });

    setMode(mode);
  }

  function renderProfileView(user, stats, orders) {
    const initials = user.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const ordersHtml =
      orders.length === 0
        ? `
          <div class="empty-state">
            <h2>No orders yet</h2>
            <p>Completed orders appear here with itemized receipts</p>
            <a href="/" class="btn btn-primary">Browse catalog</a>
          </div>
        `
        : orders
            .map(
              (order) => `
                <article class="order-card">
                  <div class="order-header">
                    <div>
                      <span class="order-number">${escapeHtml(order.orderNumber)}</span>
                      <span style="color:var(--text-muted); margin-left:12px;">
                        ${formatDate(order.createdAt)}
                      </span>
                    </div>
                    <div style="display:flex; align-items:center; gap:16px;">
                      <span class="status-label"><span class="stock-dot" style="background:var(--positive-dot);"></span>${escapeHtml(order.status)}</span>
                      <span class="price">${formatCurrency(order.total)}</span>
                    </div>
                  </div>
                  <div class="order-body">
                    <div class="order-items-list">
                      ${order.items
                        .map(
                          (item) => `
                            <div class="order-item-row">
                              <img src="${escapeHtml(item.productImage)}" alt="${escapeHtml(item.productName)}" />
                              <div class="order-item-info">
                                <a href="/product.html?id=${item.productId}" style="font-weight:500;">
                                  ${escapeHtml(item.productName)}
                                </a>
                                <div class="order-item-sub">
                                  Qty ${item.quantity} &times; ${formatCurrency(item.unitPrice)}
                                </div>
                              </div>
                              <div class="price">${formatCurrency(item.lineTotal)}</div>
                            </div>
                          `
                        )
                        .join('')}
                    </div>
                    <div class="order-footer">
                      <span>
                        Ship to: ${escapeHtml(order.shippingAddress)}, ${escapeHtml(order.shippingCity)} ${escapeHtml(
                order.shippingPostal
              )}
                      </span>
                      <span>${escapeHtml(order.paymentMethod)}</span>
                    </div>
                  </div>
                </article>
              `
            )
            .join('');

    root.innerHTML = `
      <div class="page-header">
        <h1>Account &amp; order history</h1>
        <p>Profile summary and past purchases</p>
      </div>

      <div class="account-layout">
        <aside class="panel">
          <div class="avatar-circle">${escapeHtml(initials)}</div>
          <h2 style="margin:0 0 4px; font-size:18px; line-height:24px; font-weight:500;">${escapeHtml(user.name)}</h2>
          <div style="color:var(--text-secondary); font-size:14px;">${escapeHtml(user.email)}</div>
          <div style="color:var(--text-muted); font-size:12px; margin-top:4px;">
            Member since ${formatDate(user.createdAt)}
          </div>

          <div class="profile-stats">
            <div class="profile-stat">
              <div class="profile-stat-num">${stats.orderCount}</div>
              <div class="profile-stat-lbl">Orders</div>
            </div>
            <div class="profile-stat">
              <div class="profile-stat-num">${formatCurrency(stats.totalSpent)}</div>
              <div class="profile-stat-lbl">Total spent</div>
            </div>
          </div>

          <div style="display:grid; gap:8px;">
            <a href="/cart.html" class="btn btn-outline btn-block">View cart</a>
            <button type="button" id="btn-logout" class="btn btn-danger-ghost btn-block">Sign out</button>
          </div>
        </aside>

        <section class="panel">
          <h2 class="panel-title">
            <span>Order history <span class="mono" style="color:var(--text-muted); font-size:13px; margin-left:4px;">${orders.length}</span></span>
            <a href="/" class="btn btn-ghost btn-sm">Browse catalog</a>
          </h2>
          ${ordersHtml}
        </section>
      </div>
    `;

    document.getElementById('btn-logout').addEventListener('click', async () => {
      clearSession();
      updateHeaderState();
      await refreshCartBadge();
      showToast('Signed out');
      renderAuthView('login');
    });
  }

  init();
})();
