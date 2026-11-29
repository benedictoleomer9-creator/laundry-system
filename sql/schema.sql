-- ==============================================================================
-- ADVANCED DATABASE SYSTEMS (PostgreSQL + PL/pgSQL)
-- Project: Laundry Shop Management and Real-time Tracking System (Dapitan City)
-- Schema Definition: Tables, Functions, Procedures, Triggers, Views & Audit Logs
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS laundry;
SET search_path TO laundry;

-- ------------------------------------------------------------------------------
-- 1. BASE TABLES, ALTERATIONS & INDEXES
-- ------------------------------------------------------------------------------

-- Customers Table
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,
  address VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Services Table
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  price_per_kg NUMERIC(10,2) NOT NULL CHECK (price_per_kg >= 0),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  tracking_code VARCHAR(32) NOT NULL UNIQUE,
  customer_id INT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  service_id INT NOT NULL REFERENCES services(id),
  weight_kg NUMERIC(6,2) NOT NULL CHECK (weight_kg > 0),
  total NUMERIC(10,2) NOT NULL CHECK (total >= 0),
  status VARCHAR(30) NOT NULL DEFAULT 'Received',
  payment_status VARCHAR(20) NOT NULL DEFAULT 'Unpaid',
  payment_method VARCHAR(30) NOT NULL DEFAULT 'Cash',
  amount_paid NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  deleted_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Order Status History Table
CREATE TABLE IF NOT EXISTS order_status_log (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status VARCHAR(30) NOT NULL,
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users / Staff & Admin Table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) DEFAULT 'Staff Member',
  email VARCHAR(150),
  role VARCHAR(30) NOT NULL DEFAULT 'admin',
  is_verified BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs Table (Audit Trail Requirement)
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_name VARCHAR(100) DEFAULT 'system',
  action VARCHAR(50) NOT NULL,
  entity_name VARCHAR(50) NOT NULL,
  entity_id INT,
  old_values JSONB,
  new_values JSONB,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Payments Table (Payment Monitoring)
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  method VARCHAR(30) NOT NULL DEFAULT 'Cash',
  reference_no VARCHAR(80),
  paid_by VARCHAR(100) DEFAULT 'admin',
  notes TEXT,
  paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Expenses Table (Expense Tracking)
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  category VARCHAR(60) NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by VARCHAR(100) DEFAULT 'admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Items Table (Inventory Management)
CREATE TABLE IF NOT EXISTS inventory_items (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  category VARCHAR(60) NOT NULL DEFAULT 'Supplies',
  quantity NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  reorder_level NUMERIC(10,2) NOT NULL DEFAULT 5,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inventory Stock Logs Table
CREATE TABLE IF NOT EXISTS inventory_logs (
  id SERIAL PRIMARY KEY,
  item_id INT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  change_qty NUMERIC(10,2) NOT NULL,
  reason VARCHAR(150),
  actor VARCHAR(100) DEFAULT 'admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Idempotent column & constraint upgrades for existing databases
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'Unpaid';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) NOT NULL DEFAULT 'Cash';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(120) DEFAULT 'Staff Member';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) NOT NULL DEFAULT 'admin';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE services ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'services_name_unique'
  ) THEN
    ALTER TABLE services ADD CONSTRAINT services_name_unique UNIQUE (name);
  END IF;
END $$;

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_orders_tracking_code ON orders (tracking_code);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_deleted_at ON orders (deleted_at);
CREATE INDEX IF NOT EXISTS idx_order_status_log_order_id ON order_status_log (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments (order_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_item_id ON inventory_logs (item_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_role_verified ON users (role, is_verified);

-- ------------------------------------------------------------------------------
-- 2. FIVE (5) USER-DEFINED FUNCTIONS (PL/pgSQL)
-- ------------------------------------------------------------------------------

-- Function 1: Compute transaction total with precise mathematical rounding
CREATE OR REPLACE FUNCTION fn_calculate_total(p_weight NUMERIC, p_price_per_kg NUMERIC)
RETURNS NUMERIC AS $$
BEGIN
  IF p_weight IS NULL OR p_weight <= 0 THEN
    RAISE EXCEPTION 'Weight must be greater than zero.';
  END IF;
  IF p_price_per_kg IS NULL OR p_price_per_kg < 0 THEN
    RAISE EXCEPTION 'Price per kg cannot be negative.';
  END IF;
  RETURN ROUND((p_weight * p_price_per_kg), 2);
END;
$$ LANGUAGE plpgsql;

-- Function 2: Validate order workflow status transitions
CREATE OR REPLACE FUNCTION fn_validate_order_transition(p_old_status VARCHAR, p_new_status VARCHAR)
RETURNS BOOLEAN AS $$
BEGIN
  -- Identical status is valid (no-op)
  IF p_old_status = p_new_status THEN
    RETURN TRUE;
  END IF;

  -- Business Rule: A completed order cannot be cancelled or reverted
  IF p_old_status = 'Completed' THEN
    RAISE EXCEPTION 'Business Rule Violation: Completed orders cannot be changed or cancelled.';
  END IF;

  -- Business Rule: A cancelled order cannot be reactivated
  IF p_old_status = 'Cancelled' THEN
    RAISE EXCEPTION 'Business Rule Violation: Cancelled orders cannot be reopened.';
  END IF;

  -- Valid standard statuses
  IF p_new_status NOT IN ('Received', 'Washing', 'Drying', 'Folding', 'Ready for Pickup', 'Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'Invalid order status: %', p_new_status;
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function 3: Get consolidated order summary by tracking code
CREATE OR REPLACE FUNCTION fn_get_order_summary(p_tracking_code VARCHAR)
RETURNS TABLE (
  order_id INT,
  tracking_code VARCHAR,
  customer_name VARCHAR,
  phone VARCHAR,
  service_name VARCHAR,
  weight_kg NUMERIC,
  price_per_kg NUMERIC,
  total NUMERIC,
  status VARCHAR,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    o.id AS order_id,
    o.tracking_code,
    c.name AS customer_name,
    c.phone,
    s.name AS service_name,
    o.weight_kg,
    s.price_per_kg,
    o.total,
    o.status,
    o.created_at,
    o.updated_at
  FROM orders o
  JOIN customers c ON c.id = o.customer_id
  JOIN services s ON s.id = o.service_id
  WHERE UPPER(o.tracking_code) = UPPER(p_tracking_code)
    AND o.deleted_at IS NULL;
END;
$$ LANGUAGE plpgsql;

-- Function 4: Compute dashboard statistics in database engine
CREATE OR REPLACE FUNCTION fn_get_dashboard_stats()
RETURNS TABLE (
  total_orders BIGINT,
  active_orders BIGINT,
  ready_orders BIGINT,
  completed_orders BIGINT,
  total_revenue NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT AS total_orders,
    COUNT(*) FILTER (WHERE status NOT IN ('Completed', 'Cancelled'))::BIGINT AS active_orders,
    COUNT(*) FILTER (WHERE status = 'Ready for Pickup')::BIGINT AS ready_orders,
    COUNT(*) FILTER (WHERE status = 'Completed')::BIGINT AS completed_orders,
    COALESCE(SUM(total) FILTER (WHERE status <> 'Cancelled'), 0)::NUMERIC AS total_revenue
  FROM orders
  WHERE deleted_at IS NULL;
END;
$$ LANGUAGE plpgsql;

-- Function 5: Count lifetime orders for a customer
CREATE OR REPLACE FUNCTION fn_customer_order_count(p_customer_id INT)
RETURNS INT AS $$
DECLARE
  v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM orders
  WHERE customer_id = p_customer_id AND deleted_at IS NULL;
  RETURN COALESCE(v_count, 0);
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------------------------
-- 3. SIX (6) STORED PROCEDURES (PL/pgSQL)
-- ------------------------------------------------------------------------------

-- Procedure 1: Create a complete order transaction with customer upsert & validation
CREATE OR REPLACE PROCEDURE sp_create_order(
  p_customer_name VARCHAR,
  p_phone VARCHAR,
  p_address VARCHAR,
  p_service_id INT,
  p_weight NUMERIC,
  p_tracking_code VARCHAR,
  INOUT p_order_id INT DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE
  v_cust_id INT;
  v_price NUMERIC;
  v_total NUMERIC;
BEGIN
  -- 1. Validate service
  SELECT price_per_kg INTO v_price FROM services WHERE id = p_service_id;
  IF v_price IS NULL THEN
    RAISE EXCEPTION 'Service ID % does not exist.', p_service_id;
  END IF;

  -- 2. Compute total using UDF
  v_total := fn_calculate_total(p_weight, v_price);

  -- 3. Upsert customer
  SELECT id INTO v_cust_id FROM customers WHERE phone = p_phone;
  IF v_cust_id IS NULL THEN
    INSERT INTO customers (name, phone, address)
    VALUES (p_customer_name, p_phone, p_address)
    RETURNING id INTO v_cust_id;
  ELSE
    UPDATE customers
    SET name = p_customer_name, address = COALESCE(p_address, address)
    WHERE id = v_cust_id;
  END IF;

  -- 4. Insert order
  INSERT INTO orders (tracking_code, customer_id, service_id, weight_kg, total, status)
  VALUES (p_tracking_code, v_cust_id, p_service_id, p_weight, v_total, 'Received')
  RETURNING id INTO p_order_id;
END;
$$;

-- Procedure 2: Update order status with validation and audit logging
CREATE OR REPLACE PROCEDURE sp_update_order_status(
  p_order_id INT,
  p_new_status VARCHAR,
  p_actor VARCHAR DEFAULT 'admin'
)
LANGUAGE plpgsql AS $$
DECLARE
  v_old_status VARCHAR;
  v_tracking VARCHAR;
BEGIN
  SELECT status, tracking_code INTO v_old_status, v_tracking
  FROM orders
  WHERE id = p_order_id AND deleted_at IS NULL;

  IF v_old_status IS NULL THEN
    RAISE EXCEPTION 'Order ID % not found.', p_order_id;
  END IF;

  -- Validate transition using UDF
  PERFORM fn_validate_order_transition(v_old_status, p_new_status);

  -- Update order
  UPDATE orders
  SET status = p_new_status, updated_at = CURRENT_TIMESTAMP
  WHERE id = p_order_id;

  -- Audit log record
  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, old_values, new_values, description)
  VALUES (
    p_actor,
    'STATUS_UPDATE',
    'orders',
    p_order_id,
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_new_status),
    format('Order %s status changed from %s to %s', v_tracking, v_old_status, p_new_status)
  );
END;
$$;

-- Procedure 3: Soft-delete / cancel order with reason
CREATE OR REPLACE PROCEDURE sp_soft_delete_order(
  p_order_id INT,
  p_reason TEXT DEFAULT 'Cancelled by staff',
  p_actor VARCHAR DEFAULT 'admin'
)
LANGUAGE plpgsql AS $$
DECLARE
  v_old_status VARCHAR;
  v_tracking VARCHAR;
BEGIN
  SELECT status, tracking_code INTO v_old_status, v_tracking
  FROM orders WHERE id = p_order_id;

  IF v_old_status IS NULL THEN
    RAISE EXCEPTION 'Order ID % does not exist.', p_order_id;
  END IF;

  UPDATE orders
  SET deleted_at = CURRENT_TIMESTAMP, status = 'Cancelled'
  WHERE id = p_order_id;

  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, old_values, new_values, description)
  VALUES (
    p_actor,
    'DELETE',
    'orders',
    p_order_id,
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', 'Cancelled', 'deleted_at', CURRENT_TIMESTAMP),
    format('Order %s soft-deleted. Reason: %s', v_tracking, p_reason)
  );
END;
$$;

-- Procedure 4: Update service price with audit logging
CREATE OR REPLACE PROCEDURE sp_update_service_price(
  p_service_id INT,
  p_new_price NUMERIC,
  p_changed_by VARCHAR DEFAULT 'admin'
)
LANGUAGE plpgsql AS $$
DECLARE
  v_old_price NUMERIC;
  v_name VARCHAR;
BEGIN
  IF p_new_price <= 0 THEN
    RAISE EXCEPTION 'Service price must be positive.';
  END IF;

  SELECT price_per_kg, name INTO v_old_price, v_name FROM services WHERE id = p_service_id;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Service ID % does not exist.', p_service_id;
  END IF;

  UPDATE services
  SET price_per_kg = p_new_price
  WHERE id = p_service_id;

  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, old_values, new_values, description)
  VALUES (
    p_changed_by,
    'UPDATE_PRICE',
    'services',
    p_service_id,
    jsonb_build_object('price_per_kg', v_old_price),
    jsonb_build_object('price_per_kg', p_new_price),
    format('Service %s price updated from ₱%s to ₱%s', v_name, v_old_price, p_new_price)
  );
END;
$$;

-- Procedure 5: Register new staff / admin user with verification
CREATE OR REPLACE PROCEDURE sp_register_user(
  p_username VARCHAR,
  p_password_hash VARCHAR,
  p_full_name VARCHAR,
  p_role VARCHAR DEFAULT 'staff',
  p_actor VARCHAR DEFAULT 'admin',
  p_email VARCHAR DEFAULT NULL,
  p_is_verified BOOLEAN DEFAULT FALSE
)
LANGUAGE plpgsql AS $$
DECLARE
  v_new_id INT;
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE username = p_username) THEN
    RAISE EXCEPTION 'Username "%" is already taken.', p_username;
  END IF;

  INSERT INTO users (username, password_hash, full_name, email, role, is_verified)
  VALUES (p_username, p_password_hash, p_full_name, p_email, p_role, p_is_verified)
  RETURNING id INTO v_new_id;

  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, new_values, description)
  VALUES (
    p_actor,
    'USER_REGISTER',
    'users',
    v_new_id,
    jsonb_build_object('username', p_username, 'role', p_role, 'full_name', p_full_name, 'is_verified', p_is_verified),
    format('New user "%s" registered with role "%s" (verified: %s)', p_username, p_role, p_is_verified)
  );
END;
$$;

-- Procedure 6: Record payment for an order and update payment_status atomically
CREATE OR REPLACE PROCEDURE sp_record_payment(
  p_order_id INT,
  p_amount NUMERIC,
  p_method VARCHAR DEFAULT 'Cash',
  p_reference VARCHAR DEFAULT '',
  p_actor VARCHAR DEFAULT 'admin',
  p_notes TEXT DEFAULT ''
)
LANGUAGE plpgsql AS $$
DECLARE
  v_total NUMERIC;
  v_paid NUMERIC;
  v_new_paid NUMERIC;
  v_new_status VARCHAR;
  v_tracking VARCHAR;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.';
  END IF;

  SELECT total, COALESCE(amount_paid, 0), tracking_code
  INTO v_total, v_paid, v_tracking
  FROM orders
  WHERE id = p_order_id AND deleted_at IS NULL;

  IF v_total IS NULL THEN
    RAISE EXCEPTION 'Order ID % not found.', p_order_id;
  END IF;

  v_new_paid := LEAST(v_total, v_paid + p_amount);
  IF v_new_paid >= v_total THEN
    v_new_status := 'Paid';
  ELSE
    v_new_status := 'Partial';
  END IF;

  INSERT INTO payments (order_id, amount, method, reference_no, paid_by, notes)
  VALUES (p_order_id, p_amount, p_method, NULLIF(p_reference, ''), p_actor, NULLIF(p_notes, ''));

  UPDATE orders
  SET amount_paid = v_new_paid,
      payment_status = v_new_status,
      payment_method = p_method,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = p_order_id;

  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, new_values, description)
  VALUES (
    p_actor,
    'PAYMENT',
    'orders',
    p_order_id,
    jsonb_build_object('amount', p_amount, 'method', p_method, 'payment_status', v_new_status, 'amount_paid', v_new_paid),
    format('Payment of ₱%s (%s) recorded for order %s. Status: %s', p_amount, p_method, v_tracking, v_new_status)
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. FIVE (5) DATABASE TRIGGERS
-- ------------------------------------------------------------------------------

-- Trigger 1: BEFORE INSERT ON orders -> Validate weight & compute total using UDF
CREATE OR REPLACE FUNCTION fn_trg_orders_before_insert()
RETURNS TRIGGER AS $$
DECLARE
  v_price NUMERIC;
BEGIN
  IF NEW.weight_kg IS NULL OR NEW.weight_kg <= 0 THEN
    RAISE EXCEPTION 'Weight must be greater than zero.';
  END IF;

  IF NEW.total IS NULL OR NEW.total <= 0 THEN
    SELECT price_per_kg INTO v_price FROM services WHERE id = NEW.service_id;
    IF v_price IS NOT NULL THEN
      NEW.total := fn_calculate_total(NEW.weight_kg, v_price);
    END IF;
  END IF;

  IF NEW.status IS NULL THEN
    NEW.status := 'Received';
  END IF;

  NEW.created_at := COALESCE(NEW.created_at, CURRENT_TIMESTAMP);
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_before_insert ON orders;
CREATE TRIGGER trg_orders_before_insert
BEFORE INSERT ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_trg_orders_before_insert();

-- Trigger 2: AFTER INSERT ON orders -> Record initial status log & audit entry
CREATE OR REPLACE FUNCTION fn_trg_orders_after_insert()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO order_status_log (order_id, status, changed_at)
  VALUES (NEW.id, NEW.status, CURRENT_TIMESTAMP);

  INSERT INTO audit_logs (user_name, action, entity_name, entity_id, new_values, description)
  VALUES (
    'system',
    'INSERT',
    'orders',
    NEW.id,
    jsonb_build_object('tracking_code', NEW.tracking_code, 'status', NEW.status, 'total', NEW.total),
    format('Order %s created with initial status %s', NEW.tracking_code, NEW.status)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_after_insert ON orders;
CREATE TRIGGER trg_orders_after_insert
AFTER INSERT ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_trg_orders_after_insert();

-- Trigger 3: BEFORE UPDATE ON orders -> Validate status transition & update timestamp
CREATE OR REPLACE FUNCTION fn_trg_orders_before_update()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status <> OLD.status THEN
    PERFORM fn_validate_order_transition(OLD.status, NEW.status);
  END IF;
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_before_update ON orders;
CREATE TRIGGER trg_orders_before_update
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_trg_orders_before_update();

-- Trigger 4: AFTER UPDATE ON orders -> Log status change history & audit trail
CREATE OR REPLACE FUNCTION fn_trg_orders_after_update()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status <> OLD.status THEN
    INSERT INTO order_status_log (order_id, status, changed_at)
    VALUES (NEW.id, NEW.status, CURRENT_TIMESTAMP);

    INSERT INTO audit_logs (user_name, action, entity_name, entity_id, old_values, new_values, description)
    VALUES (
      'system',
      'STATUS_CHANGE',
      'orders',
      NEW.id,
      jsonb_build_object('status', OLD.status),
      jsonb_build_object('status', NEW.status),
      format('Order %s status updated from %s to %s', NEW.tracking_code, OLD.status, NEW.status)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_after_update ON orders;
CREATE TRIGGER trg_orders_after_update
AFTER UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION fn_trg_orders_after_update();

-- Trigger 5: AFTER UPDATE ON services -> Audit service changes
CREATE OR REPLACE FUNCTION fn_trg_services_after_update()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.price_per_kg <> OLD.price_per_kg OR NEW.name <> OLD.name THEN
    INSERT INTO audit_logs (user_name, action, entity_name, entity_id, old_values, new_values, description)
    VALUES (
      'system',
      'UPDATE',
      'services',
      NEW.id,
      jsonb_build_object('name', OLD.name, 'price_per_kg', OLD.price_per_kg),
      jsonb_build_object('name', NEW.name, 'price_per_kg', NEW.price_per_kg),
      format('Service %s updated (price: ₱%s -> ₱%s)', NEW.name, OLD.price_per_kg, NEW.price_per_kg)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_services_after_update ON services;
CREATE TRIGGER trg_services_after_update
AFTER UPDATE ON services
FOR EACH ROW
EXECUTE FUNCTION fn_trg_services_after_update();

-- ------------------------------------------------------------------------------
-- 5. FIVE (5) DATABASE VIEWS
-- ------------------------------------------------------------------------------

DROP VIEW IF EXISTS vw_active_orders, vw_ready_orders, vw_completed_orders, vw_order_details CASCADE;

-- View 1: Complete order details with customer, service, and payment information
CREATE OR REPLACE VIEW vw_order_details AS
SELECT
  o.id,
  o.tracking_code,
  o.status,
  o.weight_kg,
  o.total,
  o.payment_status,
  o.payment_method,
  o.amount_paid,
  GREATEST(o.total - COALESCE(o.amount_paid, 0), 0)::NUMERIC(10,2) AS balance_due,
  o.created_at,
  o.updated_at,
  o.deleted_at,
  s.id AS service_id,
  s.name AS service,
  s.price_per_kg,
  c.id AS customer_id,
  c.name AS customer,
  c.phone,
  c.address
FROM orders o
JOIN services s ON s.id = o.service_id
JOIN customers c ON c.id = o.customer_id
WHERE o.deleted_at IS NULL;

-- View 2: Active orders currently being processed
CREATE OR REPLACE VIEW vw_active_orders AS
SELECT
  id,
  tracking_code,
  customer,
  phone,
  service,
  weight_kg,
  total,
  payment_status,
  amount_paid,
  balance_due,
  status,
  created_at
FROM vw_order_details
WHERE status NOT IN ('Completed', 'Cancelled');

-- View 3: Orders ready for customer pickup
CREATE OR REPLACE VIEW vw_ready_orders AS
SELECT
  id,
  tracking_code,
  customer,
  phone,
  service,
  weight_kg,
  total,
  payment_status,
  balance_due,
  updated_at AS ready_since
FROM vw_order_details
WHERE status = 'Ready for Pickup';

-- View 4: Completed order pickup history
CREATE OR REPLACE VIEW vw_completed_orders AS
SELECT
  id,
  tracking_code,
  customer,
  phone,
  service,
  weight_kg,
  total,
  payment_status,
  updated_at AS completed_at
FROM vw_order_details
WHERE status = 'Completed';

-- View 5: Daily revenue and order volume analytics summary
CREATE OR REPLACE VIEW vw_daily_revenue_summary AS
SELECT
  DATE(created_at) AS order_date,
  COUNT(*)::INT AS total_orders,
  COUNT(*) FILTER (WHERE status = 'Completed')::INT AS completed_orders,
  COUNT(*) FILTER (WHERE status = 'Cancelled')::INT AS cancelled_orders,
  COALESCE(SUM(total) FILTER (WHERE status <> 'Cancelled'), 0)::NUMERIC(10,2) AS daily_revenue
FROM orders
WHERE deleted_at IS NULL
GROUP BY DATE(created_at)
ORDER BY order_date DESC;

-- ------------------------------------------------------------------------------
-- 6. DEFAULT SEED DATA
-- ------------------------------------------------------------------------------

-- Insert default admin user if not exists (password: admin123)
-- SHA-256 for 'admin123': 240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9
INSERT INTO users (username, password_hash, full_name, email, role, is_verified)
VALUES ('admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 'Laundry Administrator', 'admin@dapitanlaundry.local', 'admin', true)
ON CONFLICT (username) DO NOTHING;

-- Insert default services
INSERT INTO services (name, price_per_kg) VALUES
('Wash & Fold', 45.00),
('Wash & Dry Only', 35.00),
('Dry Cleaning', 90.00),
('Comforter / Blanket', 60.00),
('Ironing / Pressing', 30.00)
ON CONFLICT (name) DO NOTHING;

-- Insert default inventory supplies
INSERT INTO inventory_items (name, category, quantity, unit, reorder_level) VALUES
('Liquid Detergent', 'Chemicals', 15, 'liters', 5),
('Fabric Conditioner', 'Chemicals', 12, 'liters', 4),
('Color-Safe Bleach', 'Chemicals', 8, 'liters', 3),
('Plastic Laundry Bags (Large)', 'Packaging', 120, 'pcs', 30),
('Clothes Hangers', 'Supplies', 60, 'pcs', 15)
ON CONFLICT (name) DO NOTHING;
