CREATE TABLE roasteries (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE DEFAULT uuidv7(),
  slug      TEXT NOT NULL UNIQUE,
  name      TEXT NOT NULL,
  city      TEXT NOT NULL
);

CREATE TABLE customers (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  nickname    TEXT,
  full_name   TEXT,
  handle      TEXT NOT NULL UNIQUE,
  plan        TEXT NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter', 'pro')),
  prefs       JSONB NOT NULL DEFAULT '{}',
  referred_by BIGINT REFERENCES customers (id)
);

CREATE TABLE products (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  roastery_id BIGINT NOT NULL REFERENCES roasteries (id),
  sku         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  price_idr INT NOT NULL CHECK (price_idr >= 0)
);

CREATE TABLE orders (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id       UUID NOT NULL UNIQUE DEFAULT uuidv7(),
  customer_id     BIGINT NOT NULL REFERENCES customers (id),
  roastery_id     BIGINT NOT NULL REFERENCES roasteries (id),
  bean            TEXT, -- a shortcut from the early days: free text. EP 06 explains the cost, EP 17 pays it off.
  status          TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'refunded')),
  total_idr     INT NOT NULL CHECK (total_idr >= 0),
  idempotency_key TEXT UNIQUE,
  attempts        INT NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One order has many products, one product is in many orders.
CREATE TABLE order_items (
  order_id   BIGINT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products (id),
  qty        INT NOT NULL CHECK (qty > 0),
  unit_idr INT NOT NULL CHECK (unit_idr >= 0), -- price at the time of purchase
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE shipments (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id   BIGINT NOT NULL REFERENCES orders (id),
  carrier    TEXT NOT NULL,
  shipped_at TIMESTAMPTZ
);

CREATE TABLE inventory (
  product_id BIGINT PRIMARY KEY REFERENCES products (id),
  bags       INT NOT NULL CHECK (bags >= 0)
);

CREATE TABLE opt_outs (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id BIGINT REFERENCES customers (id), -- NULL when a guest unsubscribes by email
  email       TEXT NOT NULL,
  reason      TEXT
);

CREATE TABLE webhook_events (
  id           TEXT PRIMARY KEY,
  payload      JSONB NOT NULL,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE email_jobs (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers (id),
  template    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at  TIMESTAMPTZ -- when a worker took the job
);

-- Postgres indexes PRIMARY KEY and UNIQUE columns for you, but never foreign keys.
CREATE INDEX orders_customer_id_idx     ON orders (customer_id);
CREATE INDEX orders_roastery_id_idx     ON orders (roastery_id);
CREATE INDEX products_roastery_id_idx   ON products (roastery_id);
CREATE INDEX order_items_product_id_idx ON order_items (product_id);
CREATE INDEX shipments_order_id_idx     ON shipments (order_id);
