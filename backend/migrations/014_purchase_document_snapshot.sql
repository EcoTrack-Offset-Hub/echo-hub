-- Old transactions stay unchanged; new purchases preserve receipt identity data.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS document_snapshot jsonb;
