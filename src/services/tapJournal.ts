// Bosishlar jurnali: odat holati o'zgargan payt, navbatga tushgan zahoti
// (habitSyncQueue.onEnqueue). Halollik auditi (integrityAudit.ts) shundan
// foydalanadi — oflayn navbat belgilarni keyin birdaniga yuborsa ham vaqt
// bosilgan payt bo'lib qoladi. Faqat shu qurilmada (localStorage), 8 kun.
import type { TapEntry } from '../utils/integrityRules';

const DAY_MS = 24 * 60 * 60 * 1000;
const JOURNAL_MAX = 600;
const JOURNAL_DAYS = 8;

const journalKey = (uid: string) => `idrok_tap_journal_${uid}`;

export function readJournal(userId: string): TapEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(journalKey(userId)) || '[]');
    return Array.isArray(list)
      ? list.filter((t) => t && typeof t.habitId === 'string' && typeof t.date === 'string' && Number.isFinite(t.at))
      : [];
  } catch {
    return [];
  }
}

export function recordTap(userId: string, entry: Omit<TapEntry, 'at'> & { at?: number }) {
  if (!userId || userId === 'user-1') return;
  const now = Date.now();
  const cutoff = now - JOURNAL_DAYS * DAY_MS;
  const list = readJournal(userId).filter((t) => t.at >= cutoff);
  list.push({ habitId: entry.habitId, date: entry.date, status: entry.status, at: entry.at ?? now });
  try { localStorage.setItem(journalKey(userId), JSON.stringify(list.slice(-JOURNAL_MAX))); } catch { /* to'lgan */ }
}
