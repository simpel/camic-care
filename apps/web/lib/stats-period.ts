export const STATS_PERIODS = ["1d", "7d", "30d", "ytd", "12m"] as const;

export type StatsPeriod = (typeof STATS_PERIODS)[number];

export const DEFAULT_STATS_PERIOD: StatsPeriod = "30d";

export const STATS_PERIOD_COOKIE = "stats-period";

export const STATS_PERIOD_LABELS: Record<StatsPeriod, string> = {
  "1d": "1D",
  "7d": "7D",
  "30d": "30D",
  ytd: "YTD",
  "12m": "12M",
};

export function parseStatsPeriod(value: string | undefined | null): StatsPeriod {
  return (STATS_PERIODS as readonly string[]).includes(value ?? "")
    ? (value as StatsPeriod)
    : DEFAULT_STATS_PERIOD;
}

export type StatsPeriodRange = {
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
};

/** Current window for `period` ending now, plus the immediately preceding
 * window of the same length to compare against for trend. `ytd`/`12m` compare
 * against the same window one calendar year earlier. */
export function getStatsPeriodRange(period: StatsPeriod, now = new Date()): StatsPeriodRange {
  const to = now;

  if (period === "ytd") {
    const from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const prevFrom = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const prevTo = new Date(
      prevFrom.getTime() + (to.getTime() - from.getTime()),
    );
    return { from, to, prevFrom, prevTo };
  }

  if (period === "12m") {
    const from = new Date(now);
    from.setUTCMonth(from.getUTCMonth() - 12);
    const prevFrom = new Date(from);
    prevFrom.setUTCMonth(prevFrom.getUTCMonth() - 12);
    return { from, to, prevFrom, prevTo: from };
  }

  const days = { "1d": 1, "7d": 7, "30d": 30 }[period];
  const spanMs = days * 24 * 60 * 60 * 1000;
  const from = new Date(to.getTime() - spanMs);
  const prevFrom = new Date(from.getTime() - spanMs);
  return { from, to, prevFrom, prevTo: from };
}

export type Trend = {
  direction: "up" | "down" | "flat";
  /** Percent change vs. the prior period, or null when the prior period was
   * zero and there's nothing meaningful to divide by. */
  deltaPct: number | null;
};

export function computeTrend(current: number, previous: number): Trend {
  if (previous === 0) {
    return { direction: current === 0 ? "flat" : "up", deltaPct: current === 0 ? 0 : null };
  }
  const deltaPct = ((current - previous) / previous) * 100;
  const direction = deltaPct > 0 ? "up" : deltaPct < 0 ? "down" : "flat";
  return { direction, deltaPct };
}
