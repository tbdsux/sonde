// One-shot migrator for the `migrate` compose service: sonde_app first, then ClickHouse.
// Each import runs that package's migrations and closes its client.
await import("@sonde/db/migrate");
await import("@sonde/clickhouse/migrate");

export {};
