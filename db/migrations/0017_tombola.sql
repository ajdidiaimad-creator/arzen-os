-- The gift tombola (ADR-135): one row per web order that earned a pick. The three boxes are filled when the order is placed; `sku_id` is set when one is opened.
CREATE TABLE tombola_draws (
  order_id   bigint PRIMARY KEY REFERENCES orders(id),
  reason     text NOT NULL CHECK (reason IN ('first','amount')),
  boxes      bigint[] NOT NULL CHECK (cardinality(boxes) = 3),
  box        smallint CHECK (box BETWEEN 0 AND 2),
  sku_id     bigint REFERENCES skus(id),
  picked_by  text CHECK (picked_by IN ('customer','store')),
  created_at timestamptz NOT NULL DEFAULT now(),
  picked_at  timestamptz
);
