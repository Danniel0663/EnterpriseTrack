CREATE TABLE IF NOT EXISTS work_orders (
    id integer GENERATED ALWAYS AS IDENTITY (START WITH 1001) PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    title text NOT NULL CHECK (length(title) BETWEEN 3 AND 100),
    area text NOT NULL CHECK (area IN ('production','assembly','quality','maintenance')),
    assignee text NOT NULL CHECK (length(assignee) BETWEEN 2 AND 80),
    due_on date NOT NULL,
    priority text NOT NULL CHECK (priority IN ('normal','high','critical')),
    status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','blocked','completed')),
    progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((status = 'completed') = (progress = 100)),
    CHECK (status <> 'planned' OR progress = 0)
);

CREATE TABLE IF NOT EXISTS order_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id integer NOT NULL REFERENCES work_orders(id),
    status text NOT NULL CHECK (status IN ('planned','in_progress','blocked','completed')),
    progress integer NOT NULL CHECK (progress BETWEEN 0 AND 100),
    note text NOT NULL CHECK (length(note) <= 300),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_events_order_idx ON order_events (order_id, id DESC);
CREATE INDEX IF NOT EXISTS work_orders_state_due_idx ON work_orders (status, due_on);

CREATE TABLE IF NOT EXISTS stock_items (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku text NOT NULL UNIQUE,
    name text NOT NULL CHECK (length(name) BETWEEN 2 AND 100),
    unit text NOT NULL CHECK (length(unit) BETWEEN 1 AND 20),
    reorder_point integer NOT NULL CHECK (reorder_point BETWEEN 0 AND 1000000000),
    on_hand integer NOT NULL DEFAULT 0 CHECK (on_hand BETWEEN 0 AND 1000000000)
);

CREATE TABLE IF NOT EXISTS stock_movements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    item_id integer NOT NULL REFERENCES stock_items(id),
    order_id integer REFERENCES work_orders(id),
    kind text NOT NULL CHECK (kind IN ('receipt','issue')),
    quantity integer NOT NULL CHECK (quantity > 0),
    balance_after integer NOT NULL CHECK (balance_after >= 0),
    note text NOT NULL CHECK (length(note) <= 300),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((kind = 'issue') = (order_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS stock_movements_item_idx ON stock_movements (item_id, id DESC);
CREATE INDEX IF NOT EXISTS stock_movements_order_idx ON stock_movements (order_id, id DESC);

CREATE TABLE IF NOT EXISTS demo_seed (
    singleton boolean PRIMARY KEY CHECK (singleton)
);

CREATE OR REPLACE VIEW operation_alerts AS
SELECT 'low_stock' AS kind, 'item' AS entity, id AS entity_id, name AS title,
       CASE WHEN on_hand = 0 THEN 'critical' ELSE 'warning' END AS severity,
       'Existencias: ' || on_hand || ' ' || unit || ' · punto de reposición: ' || reorder_point AS detail
FROM stock_items WHERE on_hand <= reorder_point
UNION ALL
SELECT 'blocked_order', 'order', id, title, 'critical', 'La orden está bloqueada.'
FROM work_orders WHERE status = 'blocked'
UNION ALL
SELECT 'overdue_order', 'order', id, title,
       CASE WHEN priority = 'critical' OR current_date - due_on >= 3 THEN 'critical' ELSE 'warning' END,
       'Vencida hace ' || (current_date - due_on) || ' día(s).'
FROM work_orders WHERE status <> 'completed' AND due_on < current_date;
