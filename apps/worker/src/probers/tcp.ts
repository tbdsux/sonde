// node:net reachability prober: up once the TCP handshake completes.
import { once } from "node:events";
import { createConnection } from "node:net";
import type { Socket } from "node:net";
import type { ProbeResult } from "./probe-result";
import { NO_TIMINGS, elapsedSince, failedProbe, withDeadline } from "./probe-result";
import { pinnedLookup, resolveTarget } from "./ssrf-guard";

// `target` is "host:port", as monitorInputSchema validates it.
export async function probeTcp({ target, timeoutMs }: { target: string; timeoutMs: number }, { allowPrivate }: { allowPrivate: boolean }): Promise<ProbeResult> {
  const deadline = AbortSignal.timeout(timeoutMs);
  const start = performance.now();
  const { hostname, port } = new URL(`tcp://${target}`);
  let socket: Socket | undefined;

  try {
    const address = await withDeadline(resolveTarget(hostname, allowPrivate), deadline);
    const dnsMs = elapsedSince(start);

    socket = createConnection({ host: hostname, port: Number(port), lookup: pinnedLookup(address) });
    await once(socket, "connect", { signal: deadline });

    return {
      ...NO_TIMINGS,
      dnsMs,
      connectMs: elapsedSince(start) - dnsMs,
      status: "up",
      statusCode: 0,
      responseTimeMs: elapsedSince(start),
      errorCode: "",
      errorMessage: "",
    };
  } catch (error) {
    return failedProbe(error, start, deadline);
  } finally {
    socket?.destroy();
  }
}
