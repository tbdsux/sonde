-- Hourly rollup target. Latency states only aggregate successful checks.
CREATE TABLE IF NOT EXISTS monitor_checks_hourly (
    monitor_id         UUID,
    bucket             DateTime('UTC'),
    total_checks       SimpleAggregateFunction(sum, UInt64),
    up_checks          SimpleAggregateFunction(sum, UInt64),
    down_checks        SimpleAggregateFunction(sum, UInt64),
    avg_response_ms    AggregateFunction(avgIf, UInt32, UInt8),
    p50_response_ms    AggregateFunction(quantileIf(0.50), UInt32, UInt8),
    p95_response_ms    AggregateFunction(quantileIf(0.95), UInt32, UInt8),
    p99_response_ms    AggregateFunction(quantileIf(0.99), UInt32, UInt8),
    min_response_ms    AggregateFunction(minIf, UInt32, UInt8),
    max_response_ms    AggregateFunction(maxIf, UInt32, UInt8)
)
ENGINE = AggregatingMergeTree
PARTITION BY toYYYYMM(bucket)
ORDER BY (monitor_id, bucket)
TTL bucket + INTERVAL 365 DAY DELETE
