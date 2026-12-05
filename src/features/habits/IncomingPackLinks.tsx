// Ilovaga tashqaridan kelgan to'plamni ushlaydi (faqat Android/iOS ilovada):
//  - idrok://pack/KOD va https://<sayt>/p/KOD (App Links)
//  - Telegram va b.dan ochilgan .idrok fayl (content:// — Filesystem o'qiydi)
// Kod saqlanadi va HabitPackImportGate qabul qilish oynasini ochadi (kirmagan
// bo'lsa — kirgandan keyin). Hech narsa chizmaydi.
import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { Encoding, Filesystem } from "@capacitor/filesystem";
import { toast } from "sonner";
import { useLang } from "../../store/LangContext";
import { parseIncomingUrl, parsePackFile } from "../../utils/incomingLink";
import { setPendingPack } from "../../utils/habitPack";
import { setPendingReferral } from "../../utils/referral";
import { setPendingGroupInvite } from "../../utils/groupInvite";

/** Ishga tushirish URL'i ham getLaunchUrl, ham appUrlOpen orqali kelishi mumkin */
const DUPLICATE_WINDOW_MS = 3000;

export function IncomingPackLinks() {
  const { t } = useLang();
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let last: { url: string; at: number } | null = null;

    const accept = (code: string, ref: string | null) => {
      if (ref) setPendingReferral(ref);
      setPendingPack(code);
    };

    const handle = async (url: string | null | undefined) => {
      if (!active || !url) return;
      const now = Date.now();
      if (last && last.url === url && now - last.at < DUPLICATE_WINDOW_MS) return;
      const link = parseIncomingUrl(url);
      if (!link) return; // auth va boshqa havolalar — App.tsx'dagi tinglovchida
      last = { url, at: now };

      if (link.kind === "pack") {
        accept(link.code, link.ref);
        return;
      }
      if (link.kind === "group") {
        // GroupInviteGate tizimga kirgandan keyin guruhlar sahifasini ochadi
        setPendingGroupInvite(link.code);
        return;
      }
      try {
        const { data } = await Filesystem.readFile({ path: link.uri, encoding: Encoding.UTF8 });
        const parsed = parsePackFile(typeof data === "string" ? data : null);
        if (!parsed) {
          toast.error(tRef.current("pack_file_invalid"));
          return;
        }
        accept(parsed.code, parsed.ref);
      } catch {
        toast.error(tRef.current("pack_file_read_error"));
      }
    };

    CapacitorApp.getLaunchUrl()
      .then((r) => handle(r?.url))
      .catch(() => {});
    const sub = CapacitorApp.addListener("appUrlOpen", (e) => {
      void handle(e.url);
    });

    return () => {
      active = false;
      void sub.then((h) => h.remove());
    };
  }, []);

  return null;
}
