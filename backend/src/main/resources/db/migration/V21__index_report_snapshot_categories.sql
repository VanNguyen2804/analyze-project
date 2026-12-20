-- Prefix lookups for a single category in draw reports, including non-C collations.
CREATE INDEX IF NOT EXISTS idx_forecast_snapshot_category_prefix ON forecast_snapshots (id varchar_pattern_ops);
CREATE INDEX IF NOT EXISTS idx_lab_snapshot_category_prefix ON ai_lab_snapshots (id varchar_pattern_ops);
CREATE INDEX IF NOT EXISTS idx_user_ticket_category_draw_date ON user_ticket (category, draw_date, checked_at DESC);
