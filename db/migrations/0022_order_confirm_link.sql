-- ADR-143: a link sent to the customer's own number confirms or cancels an order, and an unanswered call gets a time for the next one.
-- confirm_code is not the tracking token: the visitor already has that one after checkout, so it proves nothing about the phone number.
ALTER TABLE orders ADD COLUMN confirm_code text NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
ALTER TABLE orders ADD COLUMN customer_answer text CHECK (customer_answer IN ('yes','no'));
ALTER TABLE orders ADD COLUMN customer_answered_at timestamptz;
ALTER TABLE orders ADD COLUMN next_call_at timestamptz;
