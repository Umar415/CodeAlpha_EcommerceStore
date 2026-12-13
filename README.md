# Kova Goods — Full-Stack E-commerce Store

**CodeAlpha Full Stack Web Development Internship — Task 1 (Simple E-commerce Store)**

A modern, responsive full-stack e-commerce application built with **Express.js**, **Node.js built-in SQLite (`node:sqlite`)**, and vanilla **HTML, CSS, and JavaScript**, featuring local SVG product artwork that renders cleanly offline.

## Features

- **Product Catalog & Filtering (`index.html`)**
  - Responsive storefront with 10 curated products across 4 categories (`Audio`, `Workspace`, `Lighting & Home`, `Everyday Carry`).
  - Category filter pills, live debounced search, price/rating/name sorting, and real-time stock status badges (`In stock`, `Low stock`, `Out of stock`).
- **Dedicated Product Details (`product.html?id=...`)**
  - High-resolution local SVG product artwork, full description, technical specifications table, stock status, quantity selector clamped to available inventory, **Add to Cart**, **Buy Now**, and related products.
- **Persistent Shopping Cart (`cart.html`)**
  - Add, increment/decrement quantity, and remove items with live subtotal, free-shipping progress bar ($120+ threshold), estimated tax, and order total.
  - Guest cart persists in `localStorage` and syncs automatically to SQLite (`POST /api/cart/sync`) upon login or registration.
- **User Authentication & Account (`account.html` + Auth Modal)**
  - Registration and login secured with `crypto.scryptSync` (salted password hashes + timing-safe verification) and signed JWT tokens.
  - Profile summary with total order count, total spent, and itemized **Order History**.
- **Transactional Order Processing**
  - Checkout form with shipping address and payment method selection.
  - Executes inside a SQLite transaction: verifies live inventory, creates `orders` and `order_items` records, decrements `products.stock`, clears `cart_items`, and displays an Order Confirmation receipt.

## Tech Stack

- **Backend:** Node.js v24+, Express.js 5, `jsonwebtoken`, `node:crypto` (`scryptSync`)
- **Database:** Node.js built-in `node:sqlite` (`DatabaseSync`) persisted in `database.db` (auto-initialized and seeded on startup)
- **Frontend:** Vanilla HTML5, modern responsive CSS3, ES6+ JavaScript, custom local SVG product illustrations

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the server (defaults to port 3001)
npm start
```

Open [http://localhost:3001](http://localhost:3001) in your browser.

### Demo Account

The database automatically seeds 10 products, a demo user, and a sample historical order on first run:

- **Email:** `demo@kovagoods.com`
- **Password:** `DemoPass123!`

*(Also accessible with one click via the **Fill demo** button on the Sign-In form.)*

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health check |
| `GET` | `/api/products` | Public | List products (`?category=&search=&sort=`) |
| `GET` | `/api/products/:id` | Public | Product details + related products |
| `POST` | `/api/auth/register` | Public | Register a new user account |
| `POST` | `/api/auth/login` | Public | Sign in and receive JWT token |
| `GET` | `/api/auth/me` | Bearer | Current user profile & order stats |
| `GET` | `/api/cart` | Bearer | Fetch authenticated user's cart |
| `POST` | `/api/cart` | Bearer | Add item to cart (`{ productId, quantity }`) |
| `POST` | `/api/cart/sync` | Bearer | Merge guest `localStorage` cart into DB |
| `PUT` | `/api/cart/:productId` | Bearer | Update item quantity |
| `DELETE` | `/api/cart/:productId` | Bearer | Remove item from cart |
| `DELETE` | `/api/cart` | Bearer | Clear cart |
| `POST` | `/api/orders` | Bearer | Place order (transactional stock decrement) |
| `GET` | `/api/orders` | Bearer | List authenticated user's order history |
| `GET` | `/api/orders/:id` | Bearer | Retrieve a specific order |

## Project Structure

```text
CodeAlpha_EcommerceStore/
├── auth.js              # Password hashing (scryptSync) & JWT middleware
├── db.js                # SQLite schema initialization & automatic seeding
├── server.js            # Express REST API & static file server (port 3001)
├── package.json
├── README.md
└── public/
    ├── index.html       # Storefront & product listings
    ├── product.html     # Product detail page
    ├── cart.html        # Shopping cart, checkout & order confirmation
    ├── account.html     # Login, register, profile & order history
    ├── css/styles.css
    ├── js/
    │   ├── api.js       # Shared API client, auth, cart sync, header & modal
    │   ├── store.js     # Catalog filtering, search & sorting
    │   ├── product.js   # Product detail & quantity controls
    │   ├── cart.js      # Cart management, checkout & confirmation
    │   └── account.js   # Auth forms, profile & order history
    └── assets/products/ # 10 local SVG product illustrations
```
