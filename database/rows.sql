INSERT INTO roasteries (id, slug, name, city) OVERRIDING SYSTEM VALUE VALUES
  (1, 'kintamani-labs',  'Kintamani Labs',      'Denpasar'),
  (2, 'kota-kembang',    'Kota Kembang Coffee', 'Bandung'),
  (3, 'merapi-roasters', 'Merapi Roasters',     'Yogyakarta'),
  (4, 'gayo-highlands',  'Gayo Highlands',      'Takengon');

INSERT INTO customers (id, email, nickname, full_name, handle, plan, prefs, referred_by) OVERRIDING SYSTEM VALUE VALUES
  (101, 'nadia@dev.io',     'nadia_ts', 'Nadia Tan',       'ntan',       'pro',     '{"brew": "v60", "grind": "medium-fine"}', NULL),
  (102, 'dimas@ui.dev',     NULL,       'Dimas Pratama',   'dpratama',   'starter', '{"brew": "espresso"}',                    101),
  (103, 'krisna@ops.dev',   NULL,       NULL,              'ksaputra',   'pro',     '{"brew": "aeropress"}',                   101),
  (104, 'putri@app.dev',    'putri_n',  'Putri Nuraini',   'pnuraini',   'starter', '{}',                                      102),
  (105, 'anisa@data.io',    'anisa',    'Anisa Oktaviani', 'aoktaviani', 'pro',     '{"brew": "v60", "decaf": true}',          102),
  (106, 'lukman@infra.dev', NULL,       'Lukman Maulana',  'lmaulana',   'starter', '{"brew": "espresso"}',                    105),
  (107, 'sinta@pixel.co',   'sinta',    'Sinta Rahmawati', 'srahmawati', 'starter', '{}',                                      NULL),
  (108, 'wayan@bali.id',    'wayan',    'Wayan Putra',     'wputra',     'pro',     '{"brew": "tubruk"}',                      107);

INSERT INTO products (id, roastery_id, sku, name, price_idr) OVERRIDING SYSTEM VALUE VALUES
  (1, 1, 'KIN-BALI',   'Bali Kintamani',    90000),
  (2, 1, 'KIN-HONEY',  'Gayo Honey',        90000),
  (3, 2, 'KOT-BAJAWA', 'Flores Bajawa',     95000),
  (4, 3, 'MER-JAVA',   'Java Preanger',     85000),
  (5, 4, 'GAY-ACEH',   'Aceh Gayo',         80000),
  (6, 1, 'KIN-V60',    'Hario V60 Filters', 55000),
  (7, 4, 'GAY-TORA',   'Toraja Sapan',      110000),
  (8, 2, 'KOT-DECAF',  'Decaf Blend',       130000);

INSERT INTO orders (id, customer_id, roastery_id, bean, status, total_idr, idempotency_key, created_at) OVERRIDING SYSTEM VALUE VALUES
  (5001, 101, 1, 'Bali Kintamani', 'paid',     145000, 'BEAN-01', '2026-11-01T02:15:00Z'),
  (5002, 101, 1, 'Gayo Honey',     'paid',      90000, 'BEAN-02', '2026-11-06T17:30:00Z'),
  (5003, 102, 2, 'Flores Bajawa',  'refunded',  95000, 'BEAN-03', '2026-11-08T11:00:00Z'),
  (5004, 103, 1, 'Bali Kintamani', 'paid',     145000, 'BEAN-04', '2026-11-10T04:45:00Z'),
  (5005, 101, 3, 'Java Preanger',  'pending',   85000, 'BEAN-05', '2026-11-14T15:20:00Z'),
  (5006, 102, 2, NULL,             'paid',     130000, 'BEAN-06', '2026-11-19T22:10:00Z'),
  (5007, 105, 4, 'Aceh Gayo',      'paid',     160000, 'BEAN-07', '2026-11-20T08:05:00Z'),
  (5008, 106, 1, 'Bali Kintamni',  'paid',      90000, 'BEAN-08', '2026-11-20T18:40:00Z'),
  (5009, 107, 4, 'Toraja Sapan',   'shipped',  110000, 'BEAN-09', '2026-11-21T03:30:00Z'),
  (5010, 105, 3, 'Java Preanger',  'paid',     170000, 'BEAN-10', '2026-11-22T10:00:00Z'),
  (5011, 108, 1, 'Bali Kintamani', 'shipped',  270000, 'BEAN-11', '2026-11-23T01:20:00Z'),
  (5012, 107, 2, 'Flores Bajawa',  'paid',      95000, 'BEAN-12', '2026-11-23T16:55:00Z'),
  (5013, 101, 4, 'Aceh Gayo',      'paid',      80000, 'BEAN-13', '2026-11-24T09:12:00Z'),
  (5014, 106, 2, 'Decaf Blend',    'pending',  260000, 'BEAN-14', '2026-11-25T12:00:00Z'),
  (5015, 108, 3, 'Java Preanger',  'refunded',  85000, 'BEAN-15', '2026-11-26T19:45:00Z'),
  (5016, 103, 4, 'Toraja Sapan',   'paid',     220000, 'BEAN-16', '2026-11-27T05:00:00Z'),
  (5017, 105, 1, 'Gayo Honey',     'shipped',  180000, 'BEAN-17', '2026-11-28T17:10:00Z'),
  (5018, 102, 1, 'Bali Kintamani', 'paid',     145000, 'BEAN-18', '2026-11-29T02:00:00Z'),
  (5019, 108, 2, NULL,             'pending',  130000, 'BEAN-19', '2026-11-30T07:30:00Z'),
  (5020, 101, 1, 'Bali Kintamani', 'paid',     145000, 'BEAN-20', '2026-11-30T18:20:00Z');

INSERT INTO order_items (order_id, product_id, qty, unit_idr) VALUES
  (5001, 1, 1, 90000), (5001, 6, 1, 55000),
  (5002, 2, 1, 90000),
  (5003, 3, 1, 95000),
  (5004, 1, 1, 90000), (5004, 6, 1, 55000),
  (5005, 4, 1, 85000),
  (5006, 8, 1, 130000),
  (5007, 5, 2, 80000),
  (5008, 1, 1, 90000),
  (5009, 7, 1, 110000),
  (5010, 4, 2, 85000),
  (5011, 1, 3, 90000),
  (5012, 3, 1, 95000),
  (5013, 5, 1, 80000),
  (5014, 8, 2, 130000),
  (5015, 4, 1, 85000),
  (5016, 7, 2, 110000),
  (5017, 2, 2, 90000),
  (5018, 1, 1, 90000), (5018, 6, 1, 55000),
  (5019, 8, 1, 130000),
  (5020, 1, 1, 90000), (5020, 6, 1, 55000);

INSERT INTO shipments (order_id, carrier, shipped_at) VALUES
  (5001, 'J&T Express',    '2026-11-02T03:00:00Z'),
  (5001, 'SPX Express',    '2026-11-02T04:30:00Z'),
  (5009, 'SiCepat',        '2026-11-22T02:00:00Z'),
  (5011, 'JNE',            '2026-11-24T06:15:00Z'),
  (5017, 'J&T Express',    '2026-11-30T01:00:00Z');

INSERT INTO inventory (product_id, bags) VALUES
  (1, 12), (2, 8), (3, 5), (4, 3), (5, 20), (6, 40), (7, 1), (8, 6);

INSERT INTO opt_outs (customer_id, email, reason) VALUES
  (102,  'dimas@ui.dev',      'too_frequent'),
  (NULL, 'guest99@gmail.com', 'newsletter_only'),
  (106,  'lukman@infra.dev',  NULL);

INSERT INTO webhook_events (id, payload, received_at, processed_at) VALUES
  ('evt_9f2a', '{"transaction_status": "settlement", "order_id": "BEAN-01", "payment_type": "qris", "roastery": "kintamani-labs", "customer": {"email": "nadia@dev.io", "tier": "pro"}, "tags": ["subscription", "espresso", "priority"], "items": [{"sku": "KIN-BALI", "qty": 1}, {"sku": "KIN-V60", "qty": 1}], "gross_amount": "145000.00"}', '2026-11-01T02:15:01Z', '2026-11-01T02:15:02Z'),
  ('evt_b71c', '{"transaction_status": "refund", "order_id": "BEAN-03", "payment_type": "gopay", "customer": {"email": "dimas@ui.dev", "tier": "starter"}, "tags": ["refund"], "gross_amount": "95000.00"}', '2026-11-09T08:00:00Z', '2026-11-09T08:00:01Z'),
  ('evt_e05d', '{"transaction_status": "settlement", "order_id": "BEAN-07", "payment_type": "bank_transfer", "roastery": "gayo-highlands", "customer": {"email": "anisa@data.io", "tier": "pro"}, "tags": ["gift", "priority"], "items": [{"sku": "GAY-ACEH", "qty": 2}], "gross_amount": "160000.00"}', '2026-11-20T08:05:02Z', '2026-11-20T08:05:03Z'),
  ('evt_c44a', '{"transaction_status": "settlement", "order_id": "BEAN-99", "payment_type": "qris", "roastery": "kintamani-labs", "customer": {"email": "putri@app.dev", "tier": "starter"}, "tags": ["first-order"], "items": [{"sku": "KIN-BALI", "qty": 1}], "gross_amount": "90000.00"}', '2026-11-26T09:14:00Z', NULL);

INSERT INTO email_jobs (customer_id, template, status, created_at) VALUES
  (101, 'receipt',  'sent',   '2026-11-30T18:21:00Z'),
  (105, 'shipped',  'queued', '2026-11-30T01:05:00Z'),
  (108, 'reminder', 'queued', '2026-12-01T00:00:00Z'),
  (106, 'reminder', 'queued', '2026-12-01T00:00:05Z'),
  (103, 'receipt',  'failed', '2026-11-27T05:01:00Z');

SELECT setval(pg_get_serial_sequence('roasteries', 'id'), max(id)) FROM roasteries;
SELECT setval(pg_get_serial_sequence('customers', 'id'),  max(id)) FROM customers;
SELECT setval(pg_get_serial_sequence('products', 'id'),   max(id)) FROM products;
SELECT setval(pg_get_serial_sequence('orders', 'id'),     max(id)) FROM orders;
