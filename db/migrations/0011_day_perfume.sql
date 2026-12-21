-- Perfume of the day (ADR-031): one pick per Morocco day, stored so it never changes during the day and tomorrow's
-- teaser stays true. The owner can choose a day's perfume in advance; automatic picks avoid repeats.
CREATE TABLE day_perfumes (
  day date PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  chosen_by bigint REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
