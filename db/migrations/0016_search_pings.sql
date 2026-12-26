-- What the search engines were last told about each product page (IndexNow). One row per published product; '#checked' holds the time of the last look.
CREATE TABLE search_pings (
  path        text PRIMARY KEY,
  fingerprint text NOT NULL,
  sent_at     timestamptz NOT NULL DEFAULT now()
);
