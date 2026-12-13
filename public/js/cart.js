(function () {
  const {
    injectChrome,
    getCart,
    updateCartQuantity,
    removeFromCart,
    apiRequest,
    getUser,
    getToken,
    openAuthModal,
    setCartBadge,
    showToast,
    formatCurrency,
    formatDate,
    escapeHtml,
  } = window.Kova;

  injectChrome('cart');

  const root = document.getElementById('cart-root');
  const pageHeader = document.getElementById('cart-page-header');
  const subtitle = document.getElementById('cart-subtitle');

  let currentCart = null;

  async function loadCart() {
    try {
      currentCart = await getCart();
      renderCart(currentCart);
    } catch (err) {
      root.innerHTML = `
        <div class="empty-state">
          <h2>Could not load your cart</h2>
          <p>${escapeHtml(err.message)}</p>
          <a href="/" class="btn btn-primary">Return to shop</a>
        </div>
      `;
    }
  }

  function renderShippingMeter(summary) {
    const pct = Math.min(100, Math.round((summary.subtotal / summary.freeShippingThreshold) * 100));
    const message =
      summary.shipping === 0 && summary.subtotal > 0
        ? 'You unlocked <strong>free standard shipping</strong> on this order.'
        : `Add <strong>${formatCurrency(summary.freeShippingRemaining)}</strong> more to unlock free standard shipping (over ${formatCurrency(
            summary.freeShippingThreshold
          )}).`;
    return `
      <div class="shipping-meter">
        <div>${message}</div>
        <div class="shipping-bar">
          <div class="shipping-bar-fill" style="width: ${pct}%;"></div>
        </div>
      </div>
    `;
  }

  function renderCart(cart) {
    const { items, summary } = cart;
    subtitle.textContent =
      summary.itemCount === 0
        ? 'Your cart is currently empty.'
        : `${summary.itemCount} item${summary.itemCount === 1 ? '' : 's'} ready for checkout.`;

    if (items.length === 0) {
      root.innerHTML = `
        <div class="empty-state">
          <h2>Your shopping cart is empty</h2>
          <p>Explore our catalog of curated workspace, audio, and everyday carry objects.</p>
          <a href="/" class="btn btn-primary">Browse products</a>
        </div>
      `;
      return;
    }

    const user = getUser();
    const isSignedIn = Boolean(getToken() && user);

    const itemsHtml = items
      .map(
        (item) => `
          <div class="cart-item" data-product-id="${item.productId}">
            <a href="/product.html?id=${item.productId}">
              <img class="cart-item-img" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />
            </a>
            <div>
              <h3 class="cart-item-title">
                <a href="/product.html?id=${item.productId}">${escapeHtml(item.name)}</a>
              </h3>
              <div class="cart-item-meta">
                ${escapeHtml(item.category)} &middot; ${formatCurrency(item.price)} each &middot; ${item.stock} in stock
              </div>
              <div class="cart-item-actions">
                <div class="qty-stepper">
                  <button type="button" data-action="dec" data-id="${item.productId}" aria-label="Decrease quantity">&minus;</button>
                  <span>${item.quantity}</span>
                  <button type="button" data-action="inc" data-id="${item.productId}" ${item.quantity >= item.stock ? 'disabled' : ''} aria-label="Increase quantity">+</button>
                </div>
                <button type="button" class="btn btn-danger-ghost btn-sm" data-action="remove" data-id="${item.productId}">
                  Remove
                </button>
              </div>
            </div>
            <div class="cart-item-total">${formatCurrency(item.lineTotal)}</div>
          </div>
        `
      )
      .join('');

    const checkoutPanelHtml = isSignedIn
      ? `
        <div class="panel">
          <h2 class="panel-title">Shipping &amp; Payment</h2>
          <div id="checkout-error" class="form-error" style="display:none;"></div>
          <form id="checkout-form" class="form-grid">
            <div class="form-group">
              <label for="ship-name">Full name</label>
              <input id="ship-name" class="input" type="text" required value="${escapeHtml(user.name)}" />
            </div>
            <div class="form-group">
              <label for="ship-email">Email for receipt</label>
              <input id="ship-email" class="input" type="email" required value="${escapeHtml(user.email)}" />
            </div>
            <div class="form-group full">
              <label for="ship-address">Street address</label>
              <input id="ship-address" class="input" type="text" required placeholder="420 Mercer Street, Apt 4B" />
            </div>
            <div class="form-group">
              <label for="ship-city">City</label>
              <input id="ship-city" class="input" type="text" required placeholder="Portland" />
            </div>
            <div class="form-group">
              <label for="ship-postal">Postal / ZIP code</label>
              <input id="ship-postal" class="input" type="text" required placeholder="97205" />
            </div>
            <div class="form-group">
              <label for="ship-country">Country</label>
              <input id="ship-country" class="input" type="text" required value="United States" />
            </div>
            <div class="form-group">
              <label for="payment-method">Payment method</label>
              <select id="payment-method" class="select" style="width:100%;">
                <option value="Visa ending in 4242">Visa ending in 4242 (Demo)</option>
                <option value="Mastercard ending in 8810">Mastercard ending in 8810 (Demo)</option>
                <option value="Apple Pay">Apple Pay (Demo)</option>
              </select>
            </div>
            <div class="form-group full" style="margin-top:6px;">
              <button type="submit" id="place-order-btn" class="btn btn-accent btn-lg btn-block">
                Place order &mdash; ${formatCurrency(summary.total)}
              </button>
            </div>
          </form>
        </div>
      `
      : `
        <div class="panel">
          <h2 class="panel-title">Ready to checkout?</h2>
          <p style="margin:0 0 16px; color: var(--ink-secondary); font-size:0.92rem;">
            Sign in or create an account to save your cart to your profile and place your order.
            Your guest cart items will sync automatically.
          </p>
          <button type="button" id="btn-checkout-signin" class="btn btn-accent btn-lg btn-block">
            Sign in to complete checkout
          </button>
        </div>
      `;

    root.innerHTML = `
      <div class="cart-layout">
        <div>
          <div class="panel">
            <h2 class="panel-title">
              <span>Cart items (${summary.itemCount})</span>
              <a href="/" class="btn btn-ghost btn-sm">Continue shopping</a>
            </h2>
            ${renderShippingMeter(summary)}
            <div>${itemsHtml}</div>
          </div>
        </div>

        <div>
          <div class="panel">
            <h2 class="panel-title">Order Summary</h2>
            <div class="summary-rows">
              <div class="summary-row">
                <span>Subtotal</span>
                <span class="mono">${formatCurrency(summary.subtotal)}</span>
              </div>
              <div class="summary-row">
                <span>Shipping</span>
                <span class="mono">${summary.shipping === 0 ? 'Free' : formatCurrency(summary.shipping)}</span>
              </div>
              <div class="summary-row">
                <span>Estimated tax (8%)</span>
                <span class="mono">${formatCurrency(summary.tax)}</span>
              </div>
              <div class="summary-row total">
                <span>Total</span>
                <span class="mono">${formatCurrency(summary.total)}</span>
              </div>
            </div>
          </div>

          ${checkoutPanelHtml}
        </div>
      </div>
    `;

    bindCartControls();
  }

  function bindCartControls() {
    root.querySelectorAll('[data-action="dec"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const item = currentCart.items.find((i) => i.productId === id);
        if (!item) return;
        try {
          currentCart = await updateCartQuantity(id, item.quantity - 1);
          renderCart(currentCart);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-action="inc"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const item = currentCart.items.find((i) => i.productId === id);
        if (!item) return;
        try {
          currentCart = await updateCartQuantity(id, item.quantity + 1);
          renderCart(currentCart);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-action="remove"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        try {
          currentCart = await removeFromCart(id);
          showToast('Item removed from cart');
          renderCart(currentCart);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    const signinBtn = document.getElementById('btn-checkout-signin');
    if (signinBtn) {
      signinBtn.addEventListener('click', () => {
        openAuthModal(() => {
          loadCart();
        });
      });
    }

    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) {
      checkoutForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('checkout-error');
        const submitBtn = document.getElementById('place-order-btn');
        errBox.style.display = 'none';
        submitBtn.disabled = true;
        submitBtn.textContent = 'Processing order...';

        const payload = {
          shippingName: document.getElementById('ship-name').value.trim(),
          shippingEmail: document.getElementById('ship-email').value.trim(),
          shippingAddress: document.getElementById('ship-address').value.trim(),
          shippingCity: document.getElementById('ship-city').value.trim(),
          shippingPostal: document.getElementById('ship-postal').value.trim(),
          shippingCountry: document.getElementById('ship-country').value.trim(),
          paymentMethod: document.getElementById('payment-method').value,
        };

        try {
          const { order } = await apiRequest('/api/orders', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setCartBadge(0);
          showToast(`Order ${order.orderNumber} confirmed!`, 'success');
          renderConfirmation(order);
        } catch (err) {
          errBox.textContent = err.message;
          errBox.style.display = 'block';
          submitBtn.disabled = false;
          submitBtn.textContent = `Place order — ${formatCurrency(currentCart.summary.total)}`;
        }
      });
    }
  }

  function renderConfirmation(order) {
    pageHeader.style.display = 'none';
    const itemsHtml = order.items
      .map(
        (item) => `
          <div class="order-item-row">
            <img src="${escapeHtml(item.productImage)}" alt="${escapeHtml(item.productName)}" />
            <div class="order-item-info">
              <strong>${escapeHtml(item.productName)}</strong>
              <div class="order-item-sub">Qty ${item.quantity} &times; ${formatCurrency(item.unitPrice)}</div>
            </div>
            <div class="price" style="font-size:0.94rem;">${formatCurrency(item.lineTotal)}</div>
          </div>
        `
      )
      .join('');

    root.innerHTML = `
      <div class="confirmation-card">
        <div class="confirmation-icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <h1>Order confirmed</h1>
        <p style="margin:0 0 22px; color: var(--ink-secondary);">
          Thank you, <strong>${escapeHtml(order.shippingName)}</strong>. Your order
          <span class="order-number">${escapeHtml(order.orderNumber)}</span> has been placed on ${formatDate(
      order.createdAt
    )}.
        </p>

        <div class="form-notice">
          <strong>Shipping to:</strong>
          ${escapeHtml(order.shippingAddress)}, ${escapeHtml(order.shippingCity)} ${escapeHtml(
      order.shippingPostal
    )}, ${escapeHtml(order.shippingCountry)}<br />
          <strong>Payment:</strong> ${escapeHtml(order.paymentMethod)}
        </div>

        <h2 style="font-size:1rem; margin: 20px 0 12px;">Items ordered</h2>
        <div class="order-items-list">${itemsHtml}</div>

        <div class="summary-rows" style="margin-top:20px; padding-top:16px; border-top:1px solid var(--border);">
          <div class="summary-row">
            <span>Subtotal</span>
            <span class="mono">${formatCurrency(order.subtotal)}</span>
          </div>
          <div class="summary-row">
            <span>Shipping</span>
            <span class="mono">${order.shipping === 0 ? 'Free' : formatCurrency(order.shipping)}</span>
          </div>
          <div class="summary-row">
            <span>Tax</span>
            <span class="mono">${formatCurrency(order.tax)}</span>
          </div>
          <div class="summary-row total">
            <span>Total paid</span>
            <span class="mono">${formatCurrency(order.total)}</span>
          </div>
        </div>

        <div style="display:flex; gap:12px; margin-top:26px; flex-wrap:wrap;">
          <a href="/account.html" class="btn btn-primary">View order history</a>
          <a href="/" class="btn btn-outline">Continue shopping</a>
        </div>
      </div>
    `;
  }

  loadCart();
})();
