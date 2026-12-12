// G15 — ota-ona ko'rinishi: ulanishlar, kod, farzand hisoboti.
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getMyFamilyLinks, createGuardianInvite, acceptGuardianInvite, removeGuardianLink, getChildReport, type FamilyLinks, type FamilyPerson,
} from "../../services/db";
import { normalizeGuardianCode, summarizeReport, type GroupSummary } from "../../utils/guardianReport";
import { shareLink, copyText } from "../../utils/share";
import { PUBLIC_SITE_URL } from "../../config/site";

const ERR: Record<string, string> = {
  too_many_attempts: 'family_err_attempts',
  guardian_limit: 'family_err_guardian_limit',
  children_limit: 'family_err_children_limit',
  invite_limit: 'family_err_invite_limit',
  not_guardian: 'family_err_not_guardian',
  link_not_found: 'family_err_not_guardian',
  minor_guardian: 'family_err_minor_guardian',
};

export function useFamily(t: (k: any) => string, initialCode = "") {
  const [links, setLinks] = useState<FamilyLinks | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [code, setCode] = useState(normalizeGuardianCode(initialCode));
  const [joining, setJoining] = useState(false);
  const [invite, setInvite] = useState<{ code: string; expires_at: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [child, setChild] = useState<FamilyPerson | null>(null);
  const [report, setReport] = useState<{ name: string; groups: GroupSummary[]; today: string } | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const childReq = useRef<string | null>(null);

  const errText = (e: any) => {
    const msg = String(e?.message || "");
    const k = Object.keys(ERR).find((x) => msg.includes(x));
    return t(k ? ERR[k] : 'family_err_generic');
  };

  const reload = useCallback(() => {
    getMyFamilyLinks().then((l) => {
      // Ota-ona kodni ishlatib ulandi — eski (ishlatilgan) kod ko'rinib turmasin
      setLinks((prev) => {
        if (prev && l.guardians.length > prev.guardians.length) setInvite(null);
        return l;
      });
      setLoadError(false);
    }).catch(() => setLoadError(true));
  }, []);
  // Bog'lanish uzilgan (boshqa tomon uzdi) — ro'yxat yangilansin
  const isGone = (e: unknown) => /link_not_found|not_guardian/.test(String((e as any)?.message || ""));
  useEffect(() => { reload(); }, [reload]);

  async function join() {
    const c = normalizeGuardianCode(code);
    if (c.length !== 10 || joining) return;
    setJoining(true);
    try {
      const r = await acceptGuardianInvite(c);
      if (r.status === "invalid") toast.error(t('family_code_invalid'));
      else if (r.status === "self") toast.error(t('family_code_self'));
      else { toast.success(t('family_linked')); setCode(""); reload(); }
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setJoining(false);
    }
  }

  async function makeInvite() {
    if (creating) return;
    setCreating(true);
    try { setInvite(await createGuardianInvite()); }
    catch (e) { toast.error(errText(e)); }
    finally { setCreating(false); }
  }

  const inviteUrl = invite ? `${PUBLIC_SITE_URL}/family?code=${invite.code}` : "";
  async function shareInvite() {
    if (!invite) return;
    const r = await shareLink({ title: t('family_share_title'), text: t('family_share_text').replace('{code}', invite.code), url: inviteUrl });
    if (r === "copied") toast.success(t('copied'));
  }
  async function copyInvite() {
    if (invite && (await copyText(invite.code))) toast.success(t('copied'));
  }

  async function removeLink(p: FamilyPerson) {
    if (removingId) return;
    setRemovingId(p.link_id);
    try {
      await removeGuardianLink(p.link_id);
      if (child?.link_id === p.link_id) { setChild(null); setReport(null); }
      reload();
    } catch (e) {
      toast.error(errText(e));
      if (isGone(e)) reload();
    } finally {
      setRemovingId(null);
    }
  }

  async function openChild(p: FamilyPerson | null) {
    // Har ochilish — o'z so'rovi; boshqa farzand tanlansa eski javob tashlanadi
    const key = p ? `${p.link_id}:${Date.now()}` : null;
    childReq.current = key;
    setChild(p);
    setReport(null);
    if (!p) { setReportLoading(false); return; }
    setReportLoading(true);
    try {
      const r = await getChildReport(p.user_id, 14);
      if (childReq.current !== key) return;
      setReport({ name: r.name, groups: summarizeReport(r), today: r.today });
    } catch (e) {
      if (childReq.current !== key) return;
      toast.error(errText(e));
      setChild(null);
      if (isGone(e)) reload();
    } finally {
      if (childReq.current === key) setReportLoading(false);
    }
  }

  return {
    links, loadError, reload, code, setCode, joining, join, invite, creating, makeInvite, shareInvite, copyInvite,
    removingId, removeLink, child, openChild, report, reportLoading,
  };
}

export type FamilyState = ReturnType<typeof useFamily>;
