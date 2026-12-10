// Rasmli isbot: kichik rasm (bosilsa — to'liq ko'rinish). Rasm 14 kundan
// keyin o'chiriladi — havola bo'lmasa "muddati o'tgan" belgisi.
import { useEffect, useState } from "react";
import { ImageOff, Camera } from "lucide-react";
import { Sheet } from "../../../../components/Sheet";
import { useLang } from "../../../../store/LangContext";

export function ProofThumb({ path, url, size = 56 }: { path: string; url?: string; size?: number }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  // Yangi (yangilangan) havola kelsa — qayta urinib ko'ramiz
  useEffect(() => { setBroken(false); }, [url]);

  if (!url || broken) {
    return (
      <div className="rounded-xl flex items-center justify-center shrink-0 bg-white/[0.04] border border-white/[0.06]"
        style={{ width: size, height: size, color: "var(--muted-foreground)" }}
        title={url ? t('groups_photo_expired') : undefined} aria-label={t('groups_photo_alt')}>
        {url || broken ? <ImageOff size={16} /> : <Camera size={16} />}
      </div>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('groups_photo_open')}
        className="rounded-xl overflow-hidden shrink-0 border border-white/10" style={{ width: size, height: size }}>
        <img src={url} alt={t('groups_photo_alt')} loading="lazy" onError={() => setBroken(true)}
          className="object-cover" style={{ width: size, height: size }} data-path={path} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('groups_photo_alt')} icon={<Camera className="w-5 h-5" />}>
        <img src={url} alt={t('groups_photo_alt')} className="w-full rounded-xl object-contain max-h-[70vh]" />
      </Sheet>
    </>
  );
}
