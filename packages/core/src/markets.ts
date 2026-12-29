/** Where Camic Care can be adapted. Rules that differ by country (tools, help lines) refer to these codes. */
export const MARKETS = ["GB", "US", "SE"] as const;
export type Market = (typeof MARKETS)[number];

export const isMarket = (value: string | null): value is Market => (MARKETS as readonly (string | null)[]).includes(value);
