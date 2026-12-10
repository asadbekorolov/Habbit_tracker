// Rasmli/ovozli isbotlar uchun imzolangan havolalar — bir marta so'raladi va
// 50 daqiqa keshda turadi (havola 1 soat amal qiladi). Muddat yaqinlashsa
// sahifa ochiq turgan bo'lsa ham o'zi yangilanadi.
import { useEffect, useState } from "react";
import { getProofUrls } from "../../../services/db";

const TTL_MS = 50 * 60 * 1000;   // shundan keyin yangisi so'raladi
const VALID_MS = 60 * 60 * 1000; // havola shu paytgacha ishlaydi
const cache = new Map<string, { url: string; at: number }>();

function age(path: string): number {
  const c = cache.get(path);
  return c ? Date.now() - c.at : Infinity;
}

export function useProofUrls(paths: (string | null | undefined)[]): Record<string, string> {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const key = list.join("|");
  const [epoch, force] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const missing = list.filter((p) => age(p) >= TTL_MS);
    const schedule = () => {
      // Eng yaqin muddat tugaganda qayta tekshiramiz
      const next = Math.min(...list.map((p) => TTL_MS - age(p)).filter((ms) => ms > 0));
      if (Number.isFinite(next)) timer = window.setTimeout(() => alive && force((n) => n + 1), next + 1000);
    };
    if (missing.length === 0) {
      schedule();
    } else {
      getProofUrls(missing)
        .then((urls) => {
          const at = Date.now();
          for (const [p, url] of Object.entries(urls)) cache.set(p, { url, at });
          if (alive) { force((n) => n + 1); }
        })
        .catch(() => { if (alive) schedule(); /* rasm ko'rinmaydi — izoh qoladi */ });
    }
    return () => { alive = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, epoch]);

  const out: Record<string, string> = {};
  for (const p of list) {
    // Yangisi kelguncha eski (hali amal qiladigan) havola ko'rinib tursin
    if (age(p) < VALID_MS) out[p] = cache.get(p)!.url;
  }
  return out;
}
