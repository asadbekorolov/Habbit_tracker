// G16 — maktab: ro'yxat, tanlangan maktab reytingi, egasi amallari.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getMySchools, createSchool, renameSchool, resetSchoolCode, deleteSchool, getSchoolOverview, detachClassFromSchool,
  type SchoolInfo, type SchoolOverview,
} from "../../services/db";
import { shareLink, copyText } from "../../utils/share";
import { schoolErrKey } from "./schoolErrors";
import { PUBLIC_SITE_URL } from "../../config/site";

export const SCHOOL_PERIODS = [7, 30] as const;

export function useSchool(t: (k: any) => string, initialId: string | null) {
  const [schools, setSchools] = useState<SchoolInfo[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [days, setDays] = useState<number>(7);
  const [overview, setOverview] = useState<SchoolOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const reload = useCallback(() => {
    getMySchools().then((l) => { setSchools(l); setLoadError(false); }).catch(() => setLoadError(true));
  }, []);
  useEffect(() => { reload(); }, [reload]);

  // Tanlangan maktab yo'q bo'lsa — birinchisi
  const current = schools?.find((s) => s.id === selectedId) || schools?.[0] || null;
  const currentId = current?.id || null;

  const loadOverview = useCallback(() => {
    if (!currentId) { setOverview(null); return; }
    setOverviewLoading(true);
    getSchoolOverview(currentId, days)
      .then(setOverview)
      .catch((e) => { setOverview(null); toast.error(t(schoolErrKey(e))); })
      .finally(() => setOverviewLoading(false));
  }, [currentId, days]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadOverview(); }, [loadOverview]);

  async function run(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try { await fn(); } catch (e) { toast.error(t(schoolErrKey(e))); } finally { setBusy(null); }
  }

  const create = () => run("create", async () => {
    const name = newName.trim();
    if (name.length < 2) throw new Error("invalid_name");
    const s = await createSchool(name);
    setNewName("");
    setSelectedId(s.id);
    toast.success(t('school_created'));
    reload();
  });

  const rename = (name: string) => run("rename", async () => {
    if (!currentId) return;
    await renameSchool(currentId, name.trim());
    reload();
    loadOverview();
  });

  const resetCode = () => run("code", async () => {
    if (!currentId) return;
    await resetSchoolCode(currentId);
    toast.success(t('school_code_reset_done'));
    reload();
    loadOverview();
  });

  const remove = () => run("delete", async () => {
    if (!currentId) return;
    await deleteSchool(currentId);
    setSelectedId(null);
    reload();
  });

  const detach = (groupId: string) => run(`detach:${groupId}`, async () => {
    await detachClassFromSchool(groupId);
    reload();
    loadOverview();
  });

  async function shareCode() {
    if (!overview?.code) return;
    const text = t('school_share_text').replace('{name}', overview.name).replace('{code}', overview.code);
    const r = await shareLink({ title: t('school_title'), text, url: PUBLIC_SITE_URL });
    if (r === "copied") toast.success(t('copied'));
  }
  async function copyCode() {
    if (overview?.code && (await copyText(overview.code))) toast.success(t('copied'));
  }

  return {
    schools, loadError, reload, current, selectSchool: setSelectedId, days, setDays, overview, overviewLoading,
    busy, newName, setNewName, create, rename, resetCode, remove, detach, shareCode, copyCode,
  };
}

export type SchoolState = ReturnType<typeof useSchool>;
