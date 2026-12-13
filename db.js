const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'database.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');

const SEED_PRODUCTS = [
  {
    slug: 'aether-studio-headphones',
    name: 'Aether Studio Headphones',
    category: 'Audio',
    price: 249.0,
    stock: 18,
    rating: 4.9,
    review_count: 142,
    short_description: 'Closed-back wireless reference headphones with adaptive noise isolation and 42-hour battery.',
    description:
      'Engineered for focused listening at your desk or in transit, Aether Studio pairs custom 40mm beryllium-coated drivers with memory-foam lambskin cushions and machined aluminum yokes. Switch seamlessly between Bluetooth 5.3 multipoint and lossless USB-C audio.',
    specs: {
      Drivers: '40mm Beryllium Dynamic',
      Battery: '42 hours (ANC on)',
      Connectivity: 'Bluetooth 5.3, USB-C Audio, 3.5mm',
      Weight: '268g',
      Materials: 'Anodized Aluminum, Acoustic Mesh',
    },
    image_url: '/assets/products/aether-headphones.svg',
    featured: 1,
  },
  {
    slug: 'pulse-field-speaker',
    name: 'Pulse Field Portable Speaker',
    category: 'Audio',
    price: 129.0,
    stock: 14,
    rating: 4.8,
    review_count: 89,
    short_description: 'Compact brushed-steel Bluetooth speaker with dual passive radiators and tactile rotary volume.',
    description:
      'Inspired by studio field recorders, the Pulse Field delivers warm, room-filling acoustics from a palm-sized anodized enclosure. IP67 dust and water protection lets it move effortlessly from your studio shelf to weekend travel.',
    specs: {
      Output: '24W RMS Class-D Amplifier',
      Battery: '18 hours continuous playback',
      Protection: 'IP67 Dust & Water Resistant',
      Charging: 'USB-C Fast Charge (2.5 hrs)',
      Dimensions: '148 x 68 x 44 mm',
    },
    image_url: '/assets/products/pulse-speaker.svg',
    featured: 1,
  },
  {
    slug: 'kova-tactile-75-keyboard',
    name: 'Kova Tactile 75 Keyboard',
    category: 'Workspace',
    price: 189.0,
    stock: 11,
    rating: 4.9,
    review_count: 214,
    short_description: 'CNC aluminum 75% mechanical keyboard with gasket mount, hot-swap switches, and brass knob.',
    description:
      'Built for long coding and writing sessions, the Tactile 75 combines a triple-layer silicone dampening acoustic system with dye-sub PBT keycaps and factory-lubed tactile switches. Program macros across macOS, Windows, and Linux.',
    specs: {
      Layout: '75% Compact (82 keys + rotary encoder)',
      Switches: 'Hot-swappable Kova Tactile 55g',
      Chassis: 'CNC 6063 Anodized Aluminum',
      Connectivity: 'USB-C Wired, 2.4GHz, Bluetooth 5.1',
      Battery: '4000mAh rechargeable',
    },
    image_url: '/assets/products/kova-keyboard.svg',
    featured: 1,
  },
  {
    slug: 'forma-laptop-stand',
    name: 'Forma Anodized Laptop Stand',
    category: 'Workspace',
    price: 78.0,
    stock: 24,
    rating: 4.7,
    review_count: 76,
    short_description: 'Single-piece bent aluminum riser angled at 18 degrees for ergonomic eye-level posture.',
    description:
      'Milled and bead-blasted from a single 4mm slab of recycled aerospace aluminum, Forma elevates 13" to 16" laptops while improving passive airflow beneath the chassis. Soft silicone contact pads prevent scratches and micro-shifts.',
    specs: {
      Compatibility: '13" to 16" laptops (up to 4.5 kg)',
      Elevation: '135mm rear lift, 18-degree tilt',
      Material: '4mm Recycled 5052 Aluminum',
      Finish: 'Bead-blasted Warm Silver',
      CablePass: 'Integrated rear routing slot',
    },
    image_url: '/assets/products/forma-stand.svg',
    featured: 1,
  },
  {
    slug: 'meridian-wireless-mouse',
    name: 'Meridian Wireless Mouse',
    category: 'Workspace',
    price: 94.0,
    stock: 4,
    rating: 4.8,
    review_count: 118,
    short_description: 'Sculpted low-fatigue ergonomic mouse with optical micro-switches and machined alloy scroll wheel.',
    description:
      'Designed around natural wrist alignment, Meridian tracks effortlessly on wood, matte stone, and glass with its 8000 DPI optical sensor. Features a magnetic free-spin scroll wheel and silent left/right clicks.',
    specs: {
      Sensor: '8000 DPI Dark-Field Optical',
      Buttons: '6 programmable silent switches',
      Battery: 'Up to 70 days per charge',
      Connectivity: 'USB-C Receiver & 3-Device Bluetooth',
      Weight: '92g balanced',
    },
    image_url: '/assets/products/meridian-mouse.svg',
    featured: 0,
  },
  {
    slug: 'helios-desk-lamp',
    name: 'Helios Matte Desk Lamp',
    category: 'Lighting & Home',
    price: 145.0,
    stock: 9,
    rating: 4.9,
    review_count: 64,
    short_description: 'Architect-grade LED task lamp with CRI 97+ light, stepless brass dimmer, and weighted steel base.',
    description:
      'Helios casts glare-free, flicker-free illumination across your entire desk with museum-grade color accuracy. Adjust smoothly between crisp 5000K daylight for detailed work and warm 2700K evening light.',
    specs: {
      ColorAccuracy: 'CRI 97+, R9 > 92',
      ColorTemp: '2700K – 5000K Stepless',
      Brightness: '900 Lumens (12W LED)',
      Finish: 'Matte Terracotta & Brushed Brass',
      Cord: '2.0m Braided Cotton Cable',
    },
    image_url: '/assets/products/helios-lamp.svg',
    featured: 1,
  },
  {
    slug: 'sora-pourover-kettle',
    name: 'Sora Gooseneck Kettle',
    category: 'Lighting & Home',
    price: 112.0,
    stock: 16,
    rating: 4.8,
    review_count: 93,
    short_description: 'Precision electric pour-over kettle with walnut handle and degree-accurate PID temperature hold.',
    description:
      'Crafted for calm morning rituals, the Sora kettle pairs a counterbalanced stainless gooseneck spout with an OLED base dial that holds water within +/- 1 degree Celsius for up to 60 minutes.',
    specs: {
      Capacity: '0.9 Liters (30 oz)',
      TempRange: '40°C – 100°C PID Control',
      Power: '1200W Quick-Boil Element',
      Body: '304 Stainless Steel, Matte Bone',
      Handle: 'Oiled American Walnut',
    },
    image_url: '/assets/products/sora-kettle.svg',
    featured: 0,
  },
  {
    slug: 'nomad-canvas-backpack',
    name: 'Nomad Waxed Canvas Pack',
    category: 'Everyday Carry',
    price: 168.0,
    stock: 15,
    rating: 4.9,
    review_count: 157,
    short_description: '22L weather-resistant commuter backpack with suspended 16" laptop vault and anodized hooks.',
    description:
      'Constructed from 18oz dry-waxed Scottish cotton canvas and waterproof YKK AquaGuard zippers, the Nomad ages with character while shielding daily tech from rain. Clamshell opening keeps cables, notebooks, and camera gear organized.',
    specs: {
      Capacity: '22 Liters',
      LaptopSleeve: 'Suspended padded sleeve up to 16"',
      Shell: '18oz Dry-Waxed Cotton Canvas',
      Hardware: 'Anodized Aluminum G-Hooks',
      Weight: '1.08 kg',
    },
    image_url: '/assets/products/nomad-backpack.svg',
    featured: 1,
  },
  {
    slug: 'chrono-field-watch',
    name: 'Chrono Minimal Field Watch',
    category: 'Everyday Carry',
    price: 215.0,
    stock: 3,
    rating: 4.9,
    review_count: 51,
    short_description: '38mm sapphire-crystal field watch with Japanese quartz sweep movement and Italian leather strap.',
    description:
      'Stripped back to pure legibility, the Chrono Field Watch frames a matte warm-sand dial inside a bead-blasted 316L stainless steel case. Swiss Super-LumiNova indices keep time clear long after dusk.',
    specs: {
      CaseDiameter: '38mm (8.6mm slim profile)',
      Crystal: 'Anti-reflective Flat Sapphire',
      WaterResistance: '100m / 10 ATM',
      Movement: 'High-Torque Sweep Quartz',
      Strap: '20mm Quick-Release Vegetable Leather',
    },
    image_url: '/assets/products/chrono-watch.svg',
    featured: 0,
  },
  {
    slug: 'arc-mag-charge-dock',
    name: 'Arc 3-in-1 Charge Dock',
    category: 'Workspace',
    price: 64.0,
    stock: 28,
    rating: 4.7,
    review_count: 108,
    short_description: 'Weighted ceramic-top Qi2 magnetic charging stand for phone, earbuds, and watch.',
    description:
      'Eliminate nightstand and desk clutter with a single braided USB-C cable. Arc snaps phones into landscape or portrait viewing angles at 15W fast wireless charging while keeping a low-profile architectural silhouette.',
    specs: {
      Standard: 'Qi2 Certified 15W Magnetic',
      Outputs: 'Phone (15W), Earbuds (5W), Watch (5W)',
      Base: 'Weighted Cast Zinc + Matte Ceramic',
      Included: '1.5m Braided USB-C Cable',
      LED: 'Subtle ambient charge indicator',
    },
    image_url: '/assets/products/arc-dock.svg',
    featured: 0,
  },
];

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 24,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      specs TEXT NOT NULL,
      image_url TEXT NOT NULL,
      featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmed',
      subtotal REAL NOT NULL,
      shipping REAL NOT NULL,
      tax REAL NOT NULL,
      total REAL NOT NULL,
      shipping_name TEXT NOT NULL,
      shipping_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      shipping_postal TEXT NOT NULL,
      shipping_country TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Card ending in 4242',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id)
    );
  `);

  seedProductsIfEmpty();
  seedDemoUserIfEmpty();
}

function seedProductsIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (row.count > 0) return;

  const insert = db.prepare(`
    INSERT INTO products (
      slug, name, category, price, stock, rating, review_count,
      short_description, description, specs, image_url, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const p of SEED_PRODUCTS) {
      insert.run(
        p.slug,
        p.name,
        p.category,
        p.price,
        p.stock,
        p.rating,
        p.review_count,
        p.short_description,
        p.description,
        JSON.stringify(p.specs),
        p.image_url,
        p.featured
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function seedDemoUserIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row.count > 0) return;

  const passwordHash = hashPassword('DemoPass123!');
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Alex Rivera', 'demo@kovagoods.com', passwordHash);

  const demoUserId = Number(result.lastInsertRowid);

  // Seed one historical delivered order so Order History looks immediately realistic on demo login
  const firstProduct = db
    .prepare('SELECT id, name, image_url, price FROM products WHERE slug = ?')
    .get('forma-laptop-stand');
  const secondProduct = db
    .prepare('SELECT id, name, image_url, price FROM products WHERE slug = ?')
    .get('arc-mag-charge-dock');

  if (firstProduct && secondProduct) {
    const subtotal = Number((firstProduct.price + secondProduct.price).toFixed(2));
    const shipping = 0; // Free shipping over $120
    const tax = Number((subtotal * 0.08).toFixed(2));
    const total = Number((subtotal + shipping + tax).toFixed(2));

    db.exec('BEGIN');
    try {
      const orderRes = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, status, subtotal, shipping, tax, total,
            shipping_name, shipping_email, shipping_address, shipping_city,
            shipping_postal, shipping_country, payment_method, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '-5 days'))
        `)
        .run(
          'KG-2026-1042',
          demoUserId,
          'Delivered',
          subtotal,
          shipping,
          tax,
          total,
          'Alex Rivera',
          'demo@kovagoods.com',
          '420 Mercer Street, Apt 4B',
          'Portland',
          '97205',
          'United States',
          'Visa ending in 4242'
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItem = db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, product_image, unit_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertItem.run(
        orderId,
        firstProduct.id,
        firstProduct.name,
        firstProduct.image_url,
        firstProduct.price,
        1,
        firstProduct.price
      );
      insertItem.run(
        orderId,
        secondProduct.id,
        secondProduct.name,
        secondProduct.image_url,
        secondProduct.price,
        1,
        secondProduct.price
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

initializeDatabase();

module.exports = { db };
