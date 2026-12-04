// Personaj kuchlari (062) — mijoz tomoni. Hisob serverda (_character_stats);
// bu yerda faqat turlar, nomlar, skill katalogi nusxasi va ma'lumotni tekshirish.
// Katalog va odat turi qoidasi migratsiya bilan bir xil bo'lishi shart —
// tests/characterStats.test.ts solishtiradi.
import type { TKey } from "./i18n";

export type StatKind = "strength" | "speed" | "stamina" | "will";
export const STAT_KINDS: readonly StatKind[] = ["strength", "speed", "stamina", "will"];

export const STAT_LABEL_KEY: Record<StatKind, TKey> = {
  strength: "stat_strength",
  speed: "stat_speed",
  stamina: "stat_stamina",
  will: "stat_will",
};

/** Bitta kuchga faol skillar bonusi chegarasi (serverdagi 'skill_cap') */
export const SKILL_CAP = 15;

export interface SkillItem {
  id: string;
  stat: StatKind;
  bonus: number;
  hours: number;
  price: number;
}

export const SKILLS: readonly SkillItem[] = STAT_KINDS.flatMap((stat) => [
  { id: `skill_${stat}_1h`, stat, bonus: 5, hours: 1, price: 30 },
  { id: `skill_${stat}_3h`, stat, bonus: 5, hours: 3, price: 75 },
  { id: `skill_${stat}_pro`, stat, bonus: 10, hours: 1, price: 80 },
]);

/** Odat nomidan kuch turi — serverdagi _habit_stat_kind bilan bir xil */
export function habitStatKind(name: string | null | undefined, type?: string | null): StatKind {
  if (type === "negative") return "will";
  const n = (name || "").toLowerCase().replace(/[‘’ʻʼ`]/g, "'");
  if (/(yugur|qadam|yurish|walk|run|jog|velosiped|bike|cardio|kardio|бег|пробеж)/.test(n)) return "speed";
  if (/(erta turish|uyg'on|morning|ertalab)/.test(n)) return "speed";
  if (/(mashq|sport|gym|zal|turnik|otjim|adjim|push|workout|fitnes|fitness|suzish|futbol|boks|kurash|трениров|спорт|отжим)/.test(n)) return "strength";
  if (/(uyqu|uxla|sleep|suv|water|ovqat|vitamin|meva|salomat|health|dam olish|сон|вода)/.test(n)) return "stamina";
  return "will";
}

export type StatMap = Record<StatKind, number>;

export interface ActiveSkill {
  skillId: string;
  stat: StatKind;
  bonus: number;
  expiresAt: string;
}

export interface CharacterStats {
  level: number;
  base: StatMap;
  equipment: StatMap;
  skillBonus: StatMap;
  total: StatMap;
  power: number;
  skills: ActiveSkill[];
}

const zero = (): StatMap => ({ strength: 0, speed: 0, stamina: 0, will: 0 });

function statMap(raw: unknown): StatMap {
  const out = zero();
  if (raw && typeof raw === "object") {
    for (const k of STAT_KINDS) {
      const v = Number((raw as Record<string, unknown>)[k]);
      out[k] = Number.isFinite(v) ? Math.round(v) : 0;
    }
  }
  return out;
}

export const EMPTY_STATS: CharacterStats = {
  level: 1, base: zero(), equipment: zero(), skillBonus: zero(), total: zero(), power: 0, skills: [],
};

export function normalizeStats(raw: unknown): CharacterStats {
  if (!raw || typeof raw !== "object") return EMPTY_STATS;
  const r = raw as Record<string, unknown>;
  const skills = Array.isArray(r.skills)
    ? (r.skills as Record<string, unknown>[])
        .filter((s) => s && STAT_KINDS.includes(s.stat as StatKind))
        .map((s) => ({ skillId: String(s.skill_id), stat: s.stat as StatKind, bonus: Number(s.bonus) || 0, expiresAt: String(s.expires_at) }))
    : [];
  const total = statMap(r.total);
  return {
    level: Math.max(1, Number(r.level) || 1),
    base: statMap(r.base),
    equipment: statMap(r.equipment),
    skillBonus: statMap(r.skill_bonus),
    total,
    power: Number(r.power) || STAT_KINDS.reduce((s, k) => s + total[k], 0),
    skills,
  };
}

/** Skillning qolgan vaqti: "1:05" (soat:daqiqa); tugagan bo'lsa — null */
export function remainingLabel(expiresAt: string, now: number = Date.now()): string | null {
  const ms = Date.parse(expiresAt) - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalMin = Math.ceil(ms / 60000);
  return `${Math.floor(totalMin / 60)}:${String(totalMin % 60).padStart(2, "0")}`;
}

/** Shu kuchga yana qancha skill bonusi qo'shish mumkin */
export function skillRoom(stats: CharacterStats, stat: StatKind): number {
  return Math.max(0, SKILL_CAP - stats.skillBonus[stat]);
}
