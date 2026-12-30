-- ADR-142: an order can be marked «ما تأكدش», unanswered calls are counted, and an order that never went out can be deleted from the panel.
-- Deleting only hides a cancelled order: its number, history and audit stay in the database.
ALTER TABLE orders ADD COLUMN unconfirmed_at timestamptz;
ALTER TABLE orders ADD COLUMN call_attempts int NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN last_call_at timestamptz;
ALTER TABLE orders ADD COLUMN deleted_at timestamptz;
ALTER TABLE orders ADD COLUMN deleted_by bigint REFERENCES users(id);
