ALTER TABLE cart_narc_runs ADD COLUMN cart TEXT NOT NULL DEFAULT 'standard' CHECK(cart IN ('standard','rust','speed','heavy','tactical','gold'));
ALTER TABLE cart_narc_scores ADD COLUMN cart TEXT NOT NULL DEFAULT 'standard' CHECK(cart IN ('standard','rust','speed','heavy','tactical','gold'));
CREATE INDEX IF NOT EXISTS cart_narc_class_rank ON cart_narc_scores(cart, score DESC, posted_ms ASC, run_id ASC);
