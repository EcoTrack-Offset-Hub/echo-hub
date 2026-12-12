-- Additive metadata only. Never replaces values or recalculates historical records.
ALTER TABLE emission_factor_versions ADD COLUMN IF NOT EXISTS applicability jsonb NOT NULL DEFAULT '{}'::jsonb;
