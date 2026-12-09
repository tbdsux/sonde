-- Raw check telemetry.
CREATE TABLE IF NOT EXISTS monitor_checks (
    monitor_id       UUID,
    checked_at       DateTime64(3, 'UTC'),
    check_type       LowCardinality(String),       -- 'http' | 'tcp' | 'heartbeat'
    status           Enum8('up' = 1, 'down' = 2, 'degraded' = 3),
    status_code      UInt16,
    response_time_ms UInt32,
    dns_ms           UInt32,
    connect_ms       UInt32,
    tls_ms           UInt32,
    ttfb_ms          UInt32,
    tls_expiry_days  Int32,                        -- -1 if N/A
    error_code       LowCardinality(String),       -- '', 'timeout', 'dns_error', 'tls_error', 'status_mismatch', 'keyword_mismatch'
    error_message    String
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(checked_at)
ORDER BY (monitor_id, checked_at)
TTL toDateTime(checked_at) + INTERVAL 180 DAY DELETE
SETTINGS index_granularity = 8192
