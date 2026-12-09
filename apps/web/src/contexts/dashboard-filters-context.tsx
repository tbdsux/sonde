import type { AnalyticsRange } from "@sonde/shared";
import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface DashboardFilters {
  range: AnalyticsRange;
  setRange: (range: AnalyticsRange) => void;
}

const DashboardFiltersContext = createContext<DashboardFilters | null>(null);

export function DashboardFiltersProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useState<AnalyticsRange>("24h");
  const value = useMemo(() => ({ range, setRange }), [range]);

  return <DashboardFiltersContext value={value}>{children}</DashboardFiltersContext>;
}

export function useDashboardFilters() {
  const filters = useContext(DashboardFiltersContext);

  if (!filters) {
    throw new Error("useDashboardFilters must be used inside DashboardFiltersProvider");
  }

  return filters;
}
