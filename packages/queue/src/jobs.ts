// Queue names and job payload schemas. Every payload is parsed on send and on receive.
import { z } from "zod";

const noData = z.object({}).nullish();
const alertDelivery = { channelId: z.uuid().optional(), attempt: z.number().int().min(1).optional() };

export const JOB_SCHEMAS = {
  "monitor-dispatch": noData,
  "monitor-check": z.object({ monitorId: z.uuid() }),
  // Producers send one job per event; the consumer fans it out to one job per linked channel (channelId set),
  // so a failing channel retries alone. `attempt` counts our own backoff retries (apps/worker alerter).
  "alert-dispatch": z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("incident_opened"), incidentId: z.uuid(), ...alertDelivery }),
    z.object({ kind: z.literal("incident_resolved"), incidentId: z.uuid(), ...alertDelivery }),
    z.object({ kind: z.literal("ssl_expiry"), monitorId: z.uuid(), daysLeft: z.number().int(), ...alertDelivery }),
    z.object({ kind: z.literal("test"), ...alertDelivery, channelId: z.uuid() }),
  ]),
  "heartbeat-sweep": noData,
  "maintenance-cleanup": noData,
};

export type QueueName = keyof typeof JOB_SCHEMAS;

export type JobData<N extends QueueName> = z.infer<(typeof JOB_SCHEMAS)[N]>;
