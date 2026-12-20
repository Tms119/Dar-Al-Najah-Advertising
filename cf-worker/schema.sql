-- Dar Al Najah D1 SQLite Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS sign_in_guards (
  key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  last_failure_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  color TEXT NOT NULL,
  tint TEXT NOT NULL,
  hero_shape TEXT NOT NULL,
  image_key TEXT,
  sort_order INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_categories_active_order ON categories(is_active, sort_order);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_groups_cat_order ON groups(category_id, sort_order);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  badge TEXT,
  mockup_shape TEXT NOT NULL,
  image_keys TEXT NOT NULL DEFAULT '[]',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL,
  specs TEXT NOT NULL DEFAULT '[]',
  features TEXT NOT NULL DEFAULT '[]',
  variants TEXT NOT NULL DEFAULT '[]',
  range_ids TEXT NOT NULL DEFAULT '[]',
  parent_id TEXT,
  range_group TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_active_order ON products(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_parent ON products(parent_id);

CREATE TABLE IF NOT EXISTS product_groups (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pg_group_order ON product_groups(group_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_pg_product ON product_groups(product_id);

CREATE TABLE IF NOT EXISTS invoice_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  trn TEXT NOT NULL DEFAULT '',
  bank_details TEXT NOT NULL DEFAULT '',
  terms TEXT NOT NULL DEFAULT '',
  default_due_days INTEGER NOT NULL DEFAULT 7
);

CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  number TEXT,
  year INTEGER,
  status TEXT NOT NULL,
  issue_date INTEGER NOT NULL,
  due_date INTEGER,
  customer TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  items TEXT NOT NULL,
  subtotal REAL NOT NULL,
  discount REAL NOT NULL,
  vat_rate REAL NOT NULL,
  vat REAL NOT NULL,
  total REAL NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invoices_status_issue ON invoices(status, issue_date DESC);

CREATE TABLE IF NOT EXISTS studio_passes (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  used INTEGER NOT NULL DEFAULT 0,
  gen_limit INTEGER NOT NULL DEFAULT 3,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_passes_code ON studio_passes(code);

CREATE TABLE IF NOT EXISTS studio_sessions (
  id TEXT PRIMARY KEY,
  pass_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_sessions_hash ON studio_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_studio_sessions_pass ON studio_sessions(pass_id);

CREATE TABLE IF NOT EXISTS mockups (
  id TEXT PRIMARY KEY,
  storage_key TEXT NOT NULL,
  object_label TEXT NOT NULL,
  text TEXT NOT NULL,
  placement TEXT NOT NULL,
  style TEXT NOT NULL,
  aspect TEXT NOT NULL,
  extra TEXT NOT NULL,
  had_logo INTEGER NOT NULL DEFAULT 0,
  model TEXT NOT NULL,
  pass_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mockups_pass ON mockups(pass_id, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
