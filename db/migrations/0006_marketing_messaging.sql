-- ARZEN OS — 0006: messaging campaign targeting, journey enrolment log, provider delivery tracking
ALTER TABLE campaigns ADD COLUMN channel text CHECK (channel IN ('whatsapp','sms','email'));
ALTER TABLE campaigns ADD COLUMN segment text;
ALTER TABLE campaigns ADD COLUMN template_code text;
ALTER TABLE campaigns ADD COLUMN send_at timestamptz;
ALTER TABLE campaigns ADD COLUMN test_sent_at timestamptz;
ALTER TABLE campaigns ADD COLUMN notes text;
ALTER TABLE messages ADD COLUMN to_address text;
ALTER TABLE messages ADD COLUMN ref_type text;
ALTER TABLE messages ADD COLUMN ref_id text;
CREATE INDEX messages_dispatch_idx ON messages(status, send_after);
CREATE INDEX messages_customer_idx ON messages(customer_id, created_at);
CREATE TABLE journey_enrollments (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journey_id  bigint NOT NULL REFERENCES journeys(id),
  customer_id bigint NOT NULL REFERENCES customers(id),
  ref_type    text NOT NULL,
  ref_id      text NOT NULL,
  status      text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','sent','cancelled','suppressed')),
  due_at      timestamptz NOT NULL,
  cancel_reason text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journey_id, ref_type, ref_id)
);
CREATE INDEX journey_enrollments_due ON journey_enrollments(status, due_at);
