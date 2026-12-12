-- A request and its replay result commit in the same transaction as stock/ledger.
CREATE TABLE IF NOT EXISTS purchase_requests (
 company_id varchar(64) NOT NULL REFERENCES companies(id),
 idempotency_key varchar(128) NOT NULL,
 project_id varchar(64) NOT NULL,
 quantity numeric(12,2) NOT NULL CHECK(quantity>0),
 response jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,idempotency_key)
);
