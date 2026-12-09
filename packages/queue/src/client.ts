import { PgBoss } from "pg-boss";
import type { ConstructorOptions, Job, Queue, SendOptions, WorkOptions } from "pg-boss";
import { z } from "zod";
import { JOB_SCHEMAS } from "./jobs";
import type { JobData, QueueName } from "./jobs";

const { QUEUE_DATABASE_URL } = z.object({ QUEUE_DATABASE_URL: z.url() }).parse(process.env);

const HOUR = 3600;

// One job queued or active at a time for the scheduled system queues; checks dedupe per monitor (singletonKey).
const QUEUES: Record<QueueName, Omit<Queue, "name">> = {
  // notify: the per-second tick wakes the dispatcher at once instead of waiting for its 2s poll.
  "monitor-dispatch": { policy: "exclusive", expireInSeconds: 60, retryLimit: 0, deleteAfterSeconds: HOUR, notify: true },
  // notify: workers using LISTEN/NOTIFY pick checks up immediately.
  "monitor-check": { policy: "stately", expireInSeconds: 120, retryLimit: 1, deleteAfterSeconds: HOUR, notify: true },
  // Delivery retries with backoff are scheduled by the consumer itself; this only covers crashes and DB errors.
  "alert-dispatch": { retryLimit: 2, retryDelay: 30 },
  "heartbeat-sweep": { policy: "exclusive", expireInSeconds: 60, retryLimit: 0, deleteAfterSeconds: HOUR },
  "maintenance-cleanup": { policy: "exclusive", expireInSeconds: 600 },
};

export function createBoss(options: Omit<ConstructorOptions, "connectionString"> = {}) {
  // Explicit DB timeouts (pg-boss already defaults connectionTimeoutMillis to 10s).
  return new PgBoss({ connectionString: QUEUE_DATABASE_URL, options: "-c statement_timeout=30000", ...options });
}

// Idempotent. createQueue skips existing queues, so updateQueue carries later changes to QUEUES over (except policy).
export async function createQueues(boss: PgBoss) {
  for (const [name, { policy, ...options }] of Object.entries(QUEUES)) {
    await boss.createQueue(name, { policy, ...options });
    await boss.updateQueue(name, options);
  }
}

export function sendJob<N extends QueueName>(boss: PgBoss, name: N, data: JobData<N>, options: SendOptions = {}) {
  return boss.send(name, JOB_SCHEMAS[name].parse(data) ?? {}, options);
}

export function workQueue<N extends QueueName>(
  boss: PgBoss,
  name: N,
  options: WorkOptions,
  handler: (data: JobData<N>, job: Job<unknown>) => Promise<void>,
) {
  return boss.work<unknown>(name, options, async (jobs) => {
    for (const job of jobs) {
      await handler(JOB_SCHEMAS[name].parse(job.data) as JobData<N>, job);
    }
  });
}
