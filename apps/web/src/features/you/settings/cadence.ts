export const REPORT_CADENCES = ["weekly", "monthly", "off"] as const;
export type ReportCadence = (typeof REPORT_CADENCES)[number];
