-- Counts use count()/countIf(): the plan's toUInt64(status = 'up') is not valid under GROUP BY.
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_monitor_checks_hourly
TO monitor_checks_hourly AS
SELECT
    monitor_id,
    toStartOfHour(checked_at)                                        AS bucket,
    count()                                                          AS total_checks,
    countIf(status = 'up')                                           AS up_checks,
    countIf(status = 'down')                                         AS down_checks,
    avgIfState(response_time_ms, toUInt8(status = 'up'))             AS avg_response_ms,
    quantileIfState(0.50)(response_time_ms, toUInt8(status = 'up'))  AS p50_response_ms,
    quantileIfState(0.95)(response_time_ms, toUInt8(status = 'up'))  AS p95_response_ms,
    quantileIfState(0.99)(response_time_ms, toUInt8(status = 'up'))  AS p99_response_ms,
    minIfState(response_time_ms, toUInt8(status = 'up'))             AS min_response_ms,
    maxIfState(response_time_ms, toUInt8(status = 'up'))             AS max_response_ms
FROM monitor_checks
GROUP BY monitor_id, bucket
