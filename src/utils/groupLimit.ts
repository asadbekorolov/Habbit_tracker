// A'zolar limiti (G14, F5). Server bilan bir xil: 076_group_member_limit.sql.
export const FREE_MEMBER_LIMIT = 30;
export const STAR_MEMBER_LIMIT = 200;

export type GroupCapacity = { count: number; limit: number; star: boolean };
export type CapacityLevel = "ok" | "near" | "full";

/** 80% dan — "to'lib qolyapti", limitga yetsa (yoki oshsa) — "to'la" */
export function capacityLevel(c: Pick<GroupCapacity, "count" | "limit">): CapacityLevel {
  if (c.limit <= 0 || c.count >= c.limit) return "full";
  return c.count >= Math.ceil(c.limit * 0.8) ? "near" : "ok";
}

export function capacityPct(c: Pick<GroupCapacity, "count" | "limit">): number {
  if (c.limit <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((c.count / c.limit) * 100)));
}

export function normalizeCapacity(raw: any): GroupCapacity | null {
  const count = Number(raw?.count), limit = Number(raw?.limit);
  if (!Number.isFinite(count) || !Number.isFinite(limit) || limit <= 0) return null;
  return { count, limit, star: !!raw?.star };
}
