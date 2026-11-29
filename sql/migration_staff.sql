-- Migration: Add staff authentication columns
SET search_path TO laundry;

ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS email VARCHAR(150);
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT true;

-- Set existing admin users as verified
UPDATE users SET is_verified = true WHERE role = 'admin';
