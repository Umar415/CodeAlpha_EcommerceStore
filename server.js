const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { db } = require('./db');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('./auth');

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const FREE_SHIPPING_THRESHOLD = 120;
const FLAT_SHIPPING_FEE = 12;
const TAX_RATE = 0.08;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Helpers
function formatProduct(row) {
  if (!row) return null;
  let parsedSpecs = {};
  try {
    parsedSpecs = typeof row.specs === 'string' ? JSON.parse(row.specs) : row.specs || {};
  } catch {
    parsedSpecs = {};
  }
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    stock: Number(row.stock),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    shortDescription: row.short_description,
    description: row.description,
    specs: parsedSpecs,
    imageUrl: row.image_url,
    featured: Boolean(row.featured),
  };
}

function calculateCartSummary(items) {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );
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

function getUserCart(userId) {
  const rows = db
    .prepare(`
      SELECT
        ci.product_id AS productId,
        ci.quantity,
        p.name,
        p.slug,
        p.category,
        p.price,
        p.stock,
        p.image_url AS imageUrl
      FROM cart_items ci
      JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id = ?
      ORDER BY ci.id ASC
    `)
    .all(userId);

  const items = rows.map((row) => ({
    productId: Number(row.productId),
    quantity: Number(row.quantity),
    name: row.name,
    slug: row.slug,
    category: row.category,
    price: Number(row.price),
    stock: Number(row.stock),
    imageUrl: row.imageUrl,
    lineTotal: Number((Number(row.price) * Number(row.quantity)).toFixed(2)),
  }));

  return {
    items,
    summary: calculateCartSummary(items),
  };
}

function generateOrderNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(1000, 9999);
  return `KG-${year}-${suffix}`;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'kova-goods-ecommerce', timestamp: new Date().toISOString() });
});

// ==================== PRODUCTS ====================

app.get('/api/products', (req, res) => {
  const { category = '', search = '', sort = 'featured' } = req.query;

  const conditions = [];
  const params = [];

  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(String(category));
  }

  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(name) LIKE ? OR LOWER(short_description) LIKE ? OR LOWER(category) LIKE ?)'
    );
    params.push(q, q, q);
  }

  let orderBy = 'featured DESC, id ASC';
  switch (sort) {
    case 'price_asc':
      orderBy = 'price ASC, id ASC';
      break;
    case 'price_desc':
      orderBy = 'price DESC, id ASC';
      break;
    case 'name_asc':
      orderBy = 'name ASC';
      break;
    case 'rating_desc':
      orderBy = 'rating DESC, review_count DESC';
      break;
    default:
      orderBy = 'featured DESC, id ASC';
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM products ${whereClause} ORDER BY ${orderBy}`)
    .all(...params);

  const categoryRows = db
    .prepare('SELECT category, COUNT(*) AS count FROM products GROUP BY category ORDER BY category ASC')
    .all();

  res.json({
    products: rows.map(formatProduct),
    categories: categoryRows.map((c) => ({ name: c.category, count: Number(c.count) })),
  });
});

app.get('/api/products/:id', (req, res) => {
  const idParam = req.params.id;
  const numericId = Number(idParam);
  let row = null;

  if (Number.isInteger(numericId) && numericId > 0) {
    row = db.prepare('SELECT * FROM products WHERE id = ?').get(numericId);
  } else {
    row = db.prepare('SELECT * FROM products WHERE slug = ?').get(String(idParam));
  }

  if (!row) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const relatedRows = db
    .prepare(
      'SELECT * FROM products WHERE category = ? AND id != ? ORDER BY featured DESC, id ASC LIMIT 3'
    )
    .all(row.category, row.id);

  // Fill up to 3 related items from other categories if needed
  let related = relatedRows.map(formatProduct);
  if (related.length < 3) {
    const excludeIds = [row.id, ...related.map((r) => r.id)];
    const placeholders = excludeIds.map(() => '?').join(',');
    const extra = db
      .prepare(
        `SELECT * FROM products WHERE id NOT IN (${placeholders}) ORDER BY featured DESC, id ASC LIMIT ?`
      )
      .all(...excludeIds, 3 - related.length);
    related = related.concat(extra.map(formatProduct));
  }

  res.json({
    product: formatProduct(row),
    related,
  });
});

// ==================== AUTH ====================

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (name.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, passwordHash);

  const user = {
    id: Number(result.lastInsertRowid),
    name,
    email,
    createdAt: new Date().toISOString(),
  };

  const token = signToken(user);
  return res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const row = db
    .prepare('SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?')
    .get(email);

  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const user = {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
  const token = signToken(user);
  return res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const userRow = db
    .prepare('SELECT id, name, email, created_at FROM users WHERE id = ?')
    .get(req.user.id);

  if (!userRow) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  const stats = db
    .prepare(
      'SELECT COUNT(*) AS orderCount, COALESCE(SUM(total), 0) AS totalSpent FROM orders WHERE user_id = ?'
    )
    .get(req.user.id);

  return res.json({
    user: {
      id: Number(userRow.id),
      name: userRow.name,
      email: userRow.email,
      createdAt: userRow.created_at,
    },
    stats: {
      orderCount: Number(stats.orderCount),
      totalSpent: Number(Number(stats.totalSpent).toFixed(2)),
    },
  });
});

// ==================== CART ====================

app.get('/api/cart', requireAuth, (req, res) => {
  res.json(getUserCart(req.user.id));
});

app.post('/api/cart', requireAuth, (req, res) => {
  const productId = Number(req.body.productId);
  const quantity = Math.max(1, Math.floor(Number(req.body.quantity) || 1));

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: 'Valid productId is required.' });
  }

  const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  if (product.stock <= 0) {
    return res.status(400).json({ error: `${product.name} is currently out of stock.` });
  }

  const existing = db
    .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
    .get(req.user.id, productId);

  const nextQty = (existing ? Number(existing.quantity) : 0) + quantity;
  if (nextQty > product.stock) {
    return res.status(400).json({
      error: `Only ${product.stock} unit(s) of ${product.name} available in stock.`,
    });
  }

  if (existing) {
    db.prepare(
      "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ?"
    ).run(nextQty, req.user.id, productId);
  } else {
    db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
      req.user.id,
      productId,
      nextQty
    );
  }

  return res.status(201).json(getUserCart(req.user.id));
});

app.post('/api/cart/sync', requireAuth, (req, res) => {
  const guestItems = Array.isArray(req.body.items) ? req.body.items : [];

  db.exec('BEGIN');
  try {
    for (const entry of guestItems) {
      const productId = Number(entry.productId);
      const quantity = Math.floor(Number(entry.quantity) || 0);
      if (!Number.isInteger(productId) || productId <= 0 || quantity <= 0) continue;

      const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId);
      if (!product || product.stock <= 0) continue;

      const existing = db
        .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
        .get(req.user.id, productId);

      const mergedQty = Math.min(
        Number(product.stock),
        (existing ? Number(existing.quantity) : 0) + quantity
      );

      if (existing) {
        db.prepare(
          "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ?"
        ).run(mergedQty, req.user.id, productId);
      } else {
        db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
          req.user.id,
          productId,
          mergedQty
        );
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return res.json(getUserCart(req.user.id));
});

app.put('/api/cart/:productId', requireAuth, (req, res) => {
  const productId = Number(req.params.productId);
  const quantity = Math.floor(Number(req.body.quantity));

  if (!Number.isInteger(productId) || productId <= 0 || Number.isNaN(quantity)) {
    return res.status(400).json({ error: 'Valid productId and quantity are required.' });
  }

  if (quantity <= 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
      req.user.id,
      productId
    );
    return res.json(getUserCart(req.user.id));
  }

  const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId);
  if (!product) {
    return res.status(404).json({ error: 'Product not found.' });
  }
  if (quantity > product.stock) {
    return res.status(400).json({
      error: `Only ${product.stock} unit(s) of ${product.name} available.`,
    });
  }

  const existing = db
    .prepare('SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?')
    .get(req.user.id, productId);

  if (existing) {
    db.prepare(
      "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE user_id = ? AND product_id = ?"
    ).run(quantity, req.user.id, productId);
  } else {
    db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
      req.user.id,
      productId,
      quantity
    );
  }

  return res.json(getUserCart(req.user.id));
});

app.delete('/api/cart/:productId', requireAuth, (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ error: 'Invalid productId.' });
  }

  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
    req.user.id,
    productId
  );
  return res.json(getUserCart(req.user.id));
});

app.delete('/api/cart', requireAuth, (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
  return res.json(getUserCart(req.user.id));
});

// ==================== ORDERS ====================

app.post('/api/orders', requireAuth, (req, res) => {
  const shippingName = String(req.body.shippingName || '').trim();
  const shippingEmail = String(req.body.shippingEmail || '').trim();
  const shippingAddress = String(req.body.shippingAddress || '').trim();
  const shippingCity = String(req.body.shippingCity || '').trim();
  const shippingPostal = String(req.body.shippingPostal || '').trim();
  const shippingCountry = String(req.body.shippingCountry || '').trim();
  const paymentMethod = String(req.body.paymentMethod || 'Visa ending in 4242').trim();

  if (
    !shippingName ||
    !isValidEmail(shippingEmail) ||
    !shippingAddress ||
    !shippingCity ||
    !shippingPostal ||
    !shippingCountry
  ) {
    return res.status(400).json({
      error: 'Please complete all required shipping fields with a valid email address.',
    });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const cart = getUserCart(req.user.id);
    if (cart.items.length === 0) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Your cart is empty.' });
    }

    // Re-check stock for all items inside the transaction
    for (const item of cart.items) {
      const fresh = db.prepare('SELECT stock, name FROM products WHERE id = ?').get(item.productId);
      if (!fresh || fresh.stock < item.quantity) {
        db.exec('ROLLBACK');
        return res.status(409).json({
          error: `Insufficient stock for ${item.name}. Available: ${fresh ? fresh.stock : 0}.`,
        });
      }
    }

    // Generate unique order number
    let orderNumber = generateOrderNumber();
    while (db.prepare('SELECT id FROM orders WHERE order_number = ?').get(orderNumber)) {
      orderNumber = generateOrderNumber();
    }

    const { subtotal, shipping, tax, total } = cart.summary;

    const orderResult = db
      .prepare(`
        INSERT INTO orders (
          order_number, user_id, status, subtotal, shipping, tax, total,
          shipping_name, shipping_email, shipping_address, shipping_city,
          shipping_postal, shipping_country, payment_method
        ) VALUES (?, ?, 'Confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        orderNumber,
        req.user.id,
        subtotal,
        shipping,
        tax,
        total,
        shippingName,
        shippingEmail,
        shippingAddress,
        shippingCity,
        shippingPostal,
        shippingCountry,
        paymentMethod
      );

    const orderId = Number(orderResult.lastInsertRowid);

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, product_image, unit_price, quantity, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const decrementStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

    for (const item of cart.items) {
      insertItem.run(
        orderId,
        item.productId,
        item.name,
        item.imageUrl,
        item.price,
        item.quantity,
        item.lineTotal
      );
      decrementStock.run(item.quantity, item.productId);
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
    db.exec('COMMIT');

    const createdOrder = fetchOrderWithItems(orderId, req.user.id);
    return res.status(201).json({ order: createdOrder });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

function formatOrderRow(row, items) {
  return {
    id: Number(row.id),
    orderNumber: row.order_number,
    status: row.status,
    subtotal: Number(row.subtotal),
    shipping: Number(row.shipping),
    tax: Number(row.tax),
    total: Number(row.total),
    shippingName: row.shipping_name,
    shippingEmail: row.shipping_email,
    shippingAddress: row.shipping_address,
    shippingCity: row.shipping_city,
    shippingPostal: row.shipping_postal,
    shippingCountry: row.shipping_country,
    paymentMethod: row.payment_method,
    createdAt: row.created_at,
    items: items.map((it) => ({
      id: Number(it.id),
      productId: Number(it.product_id),
      productName: it.product_name,
      productImage: it.product_image,
      unitPrice: Number(it.unit_price),
      quantity: Number(it.quantity),
      lineTotal: Number(it.line_total),
    })),
  };
}

function fetchOrderWithItems(orderId, userId) {
  const row = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(orderId, userId);
  if (!row) return null;
  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId);
  return formatOrderRow(row, items);
}

app.get('/api/orders', requireAuth, (req, res) => {
  const orderRows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
    .all(req.user.id);

  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC');
  const orders = orderRows.map((row) => formatOrderRow(row, itemsStmt.all(row.id)));

  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }
  const order = fetchOrderWithItems(orderId, req.user.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }
  return res.json({ order });
});

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Kova Goods store running at http://localhost:${PORT}`);
  });
}

module.exports = { app };
