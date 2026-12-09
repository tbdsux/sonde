import type { AnalyticsRange } from "@sonde/shared";
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { orpc } from "~/orpc/client";

export type MonitorWithUptime = Awaited<ReturnType<typeof orpc.analytics.overview.call>>[number];

interface MonitorDetail {
  monitor: MonitorWithUptime;
  // A group's monitors; empty for anything else.
  members: MonitorWithUptime[];
  range: AnalyticsRange;
  setRange: (range: AnalyticsRange) => void;
}

const MonitorDetailContext = createContext<MonitorDetail | null>(null);

export function MonitorDetailProvider({
  monitor,
  members,
  children,
}: {
  monitor: MonitorWithUptime;
  members: MonitorWithUptime[];
  children: ReactNode;
}) {
  const [range, setRange] = useState<AnalyticsRange>("24h");
  const value = useMemo(() => ({ monitor, members, range, setRange }), [monitor, members, range]);

  return <MonitorDetailContext value={value}>{children}</MonitorDetailContext>;
}

export function useMonitorDetail() {
  const detail = useContext(MonitorDetailContext);

  if (!detail) {
    throw new Error("useMonitorDetail must be used inside MonitorDetailProvider");
  }

  return detail;
}
