// Guruh tafsilotlari — umumiy turlar, konstantalar va yordamchilar.
import { MONTHS_FULL, MONTHS_SHORT, type Lang } from "../../utils/i18n";


// Sanalar ilovaning o'z oy nomlari bilan: brauzerning uz-UZ ma'lumoti chala —
// toLocaleDateString("uz-UZ") "2026 M12" / "M12 4" qaytaradi.
function langOf(lang: string): Lang {
  return lang === "ru" || lang === "en" ? lang : "uz";
}

/** "2026-12-04" -> "4 Dek" */
export function shortDate(lang: string, dateStr: string): string {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[langOf(lang)][m - 1] || m}`;
}

/** Sana -> "Dekabr 2026" */
export function monthYear(lang: string, date: Date): string {
  return `${MONTHS_FULL[langOf(lang)][date.getMonth()]} ${date.getFullYear()}`;
}


export interface GroupsPageProps {
  onUserClick?: (userId: string) => void;
}


// Guruh ichi yorliqlari: Bugun · (sardor) Tekshirish · Reyting · A'zolar
export type DetailTab = "today" | "review" | "rating" | "members";

export const DETAIL_TABS: readonly DetailTab[] = ["today", "review", "rating", "members"];

/** "?tab=review" -> "review"; noma'lum qiymat — null */
export function parseDetailTab(raw: string | null | undefined): DetailTab | null {
  return (DETAIL_TABS as readonly string[]).includes(raw || "") ? (raw as DetailTab) : null;
}


export type LogState = {
  id: string;
  completed: boolean;
  status: "pending" | "approved" | "rejected" | "auto";
  proofNote: string;
  rejectReason?: string;
  /** G9: 'timer' | 'health' | 'trust' | 'spot' | null */
  source?: "trust" | "spot" | "timer" | "health" | null;
};
