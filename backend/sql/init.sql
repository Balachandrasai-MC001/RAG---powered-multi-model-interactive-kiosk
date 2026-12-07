CREATE EXTENSION IF NOT EXISTS vector;

-- Structured college records (admissions, fees, exams, scholarships, transport, office hours...)
CREATE TABLE IF NOT EXISTS college_records (
    id              TEXT PRIMARY KEY,
    department      TEXT NOT NULL,
    category        TEXT NOT NULL,
    effective_date  DATE NOT NULL,
    expiry_date     DATE NOT NULL,
    office_location TEXT NOT NULL,
    office_hours    TEXT NOT NULL,
    source_document TEXT NOT NULL,
    title           TEXT NOT NULL,
    content         TEXT NOT NULL,
    embedding       vector(1536) NOT NULL,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS college_records_embedding_idx
    ON college_records USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS college_records_validity_idx
    ON college_records (effective_date, expiry_date);

-- Anonymized query log: no session/user identifiers, PII scrubbed before insert.
CREATE TABLE IF NOT EXISTS query_logs (
    id            BIGSERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    mode          TEXT NOT NULL CHECK (mode IN ('text', 'voice')),
    query_text    TEXT NOT NULL,
    answered      BOOLEAN NOT NULL,
    record_ids    TEXT[] NOT NULL DEFAULT '{}',
    top_score     REAL,
    latency_ms    INTEGER
);
