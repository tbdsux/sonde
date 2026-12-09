-- Runs once, on the first boot of an empty Postgres volume.
-- sonde_app: Drizzle-managed app data. sonde_queue: pg-boss only.
CREATE DATABASE sonde_app;
CREATE DATABASE sonde_queue;
