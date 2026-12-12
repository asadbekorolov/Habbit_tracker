// G16 — maktab: ro'yxat, tanlangan maktab reytingi, egasi amallari.
import { useCallback, useEffect, useRef, useState } from "react";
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
  const [overviewError, setOverviewError] = useState(false);
  const reqId = useRef(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const reload = useCallback(() => {
    return getMySchools().then((l) => { setSchools(l); setLoadError(false); }).catch(() => setLoadError(true));
  }, []);
  useEffect(() => { reload(); }, [reload]);

  // Tanlangan maktab yo'q bo'lsa — birinchisi
  const current = schools?.find((s) => s.id === selectedId) || schools?.[0] || null;
  const currentId = current?.id || null;

  const loadOverview = useCallback(() => {
    const my = ++reqId.current;
    if (!currentId) { setOverview(null); setOverviewLoading(false); return; }
    setOverviewLoading(true);
    setOverviewError(false);
    getSchoolOverview(currentId, days)
      // Davr yoki maktab almashsa — eski javob yangisini bosib ketmasin
      .then((o) => { if (my === reqId.current) setOverview(o); })
      .catch(() => { if (my === reqId.current) { setOverview(null); setOverviewError(true); } })
      .finally(() => { if (my === reqId.current) setOverviewLoading(false); });
  }, [currentId, days]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadOverview(); }, [loadOverview]);
  // Maktab almashsa — eskisining nomi/kodi bir lahza ham ko'rinmasin (noto'g'ri kod ulashilmasin)
  useEffect(() => { setOverview((o) => (o && o.id !== currentId ? null : o)); }, [currentId]);

  // Ref — bir kadrda ikki bosish ham ikkinchi so'rov yubormasin
  const busyRef = useRef(false);
  async function run(key: string, fn: () => Promise<void>): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key);
    try { await fn(); return true; } catch (e) { toast.error(t(schoolErrKey(e))); return false; } finally { busyRef.current = false; setBusy(null); }
  }

  const create = () => run("create", async () => {
    const name = newName.trim();
    if (name.length < 2) throw new Error("invalid_name");
    const s = await createSchool(name);
    setNewName("");
    toast.success(t('school_created'));
    // Avval ro'yxat yangilansin, keyin tanlansin (aks holda boshqa maktab bir lahza yuklanadi)
    await reload();
    setSelectedId(s.id);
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
    schools, loadError, reload, current, selectSchool: setSelectedId, days, setDays, overview, overviewLoading, overviewError, loadOverview,
    busy, newName, setNewName, create, rename, resetCode, remove, detach, shareCode, copyCode,
  };
}

export type SchoolState = ReturnType<typeof useSchool>;
