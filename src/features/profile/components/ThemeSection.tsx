// Sozlamalar → "Ko'rinish va ranglar": asosiy rang (tayyor yoki o'z rangi) va fon.
// O'zgarish darhol butun ilovaga qo'llanadi va qurilmada saqlanadi.
import { useMemo } from "react";
import { Check, Palette, RotateCcw, Pipette } from "lucide-react";
import { useLang } from "../../../store/LangContext";
import { useTheme } from "../../../services/themeService";
import {
  ACCENT_IDS,
  BACKGROUND_IDS,
  BACKGROUNDS,
  DEFAULT_THEME,
  accentHue,
  accentSwatch,
  isDefaultTheme,
  type AccentId,
  type BackgroundId,
} from "../../../utils/theme";
import type { TKey } from "../../../utils/i18n";

const ACCENT_LABEL: Record<AccentId, TKey> = {
  emerald: "theme_accent_emerald",
  cyan: "theme_accent_cyan",
  sky: "theme_accent_sky",
  blue: "theme_accent_blue",
  violet: "theme_accent_violet",
  fuchsia: "theme_accent_fuchsia",
  pink: "theme_accent_pink",
  lime: "theme_accent_lime",
  amber: "theme_accent_amber",
};

const BG_LABEL: Record<BackgroundId, TKey> = {
  night: "theme_bg_night",
  amoled: "theme_bg_amoled",
  graphite: "theme_bg_graphite",
  ocean: "theme_bg_ocean",
  plum: "theme_bg_plum",
  forest: "theme_bg_forest",
};

const HUE_STEPS = Array.from({ length: 13 }, (_, i) => i * 30);

export function ThemeSection() {
  const { t } = useLang();
  const [prefs, setPrefs] = useTheme();
  const hueTrack = useMemo(
    () => `linear-gradient(90deg, ${HUE_STEPS.map((h) => accentSwatch("custom", h)).join(", ")})`,
    []
  );
  const customColor = accentSwatch("custom", prefs.hue);

  return (
    <section className="rounded-3xl bg-slate-900/50 border border-slate-800/80 p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-400">
          <Palette className="w-4 h-4 text-emerald-400" /> {t("st_theme")}
        </h3>
        {!isDefaultTheme(prefs) && (
          <button
            type="button"
            onClick={() => setPrefs({ ...DEFAULT_THEME })}
            className="flex items-center gap-1 -mt-1 px-2.5 py-1 rounded-full bg-slate-800/70 border border-slate-700 text-[11px] font-semibold text-slate-300 active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> {t("st_theme_reset")}
          </button>
        )}
      </div>
      <p className="text-[11px] text-slate-400 leading-snug px-1 -mt-2">{t("st_theme_sub")}</p>

      {/* Asosiy rang */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-200 px-1">{t("st_theme_accent")}</p>
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={t("st_theme_accent")}>
          {ACCENT_IDS.map((id) => (
            <Swatch
              key={id}
              color={accentSwatch(id)}
              label={t(ACCENT_LABEL[id])}
              selected={prefs.accent === id}
              badge={id === DEFAULT_THEME.accent ? t("st_theme_default") : undefined}
              onSelect={() => setPrefs({ ...prefs, accent: id })}
            />
          ))}
          <Swatch
            color={prefs.accent === "custom" ? customColor : hueTrack}
            gradient={prefs.accent !== "custom"}
            label={t("st_theme_custom")}
            selected={prefs.accent === "custom"}
            icon={<Pipette className="w-4 h-4 text-white drop-shadow" />}
            onSelect={() => setPrefs({ ...prefs, accent: "custom", hue: accentHue(prefs) })}
          />
        </div>
        {prefs.accent === "custom" && (
          <div className="rounded-2xl bg-slate-950/50 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span>{t("st_theme_hue")}</span>
              <span className="font-mono text-slate-400">{prefs.hue}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              step={1}
              value={prefs.hue}
              aria-label={t("st_theme_hue")}
              onChange={(e) => setPrefs({ ...prefs, accent: "custom", hue: Number(e.target.value) })}
              className="theme-hue w-full h-3 rounded-full appearance-none cursor-pointer"
              style={{ background: hueTrack, ["--thumb" as string]: customColor }}
            />
          </div>
        )}
      </div>

      {/* Fon */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-200 px-1">{t("st_theme_bg")}</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("st_theme_bg")}>
          {BACKGROUND_IDS.map((id) => {
            const on = prefs.bg === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPrefs({ ...prefs, bg: id })}
                className={`relative h-14 rounded-2xl border px-2.5 flex items-end text-left active:scale-95 transition-all cursor-pointer ${
                  on ? "border-emerald-400 ring-2 ring-emerald-400/40" : "border-slate-700/80"
                }`}
                style={{ background: BACKGROUNDS[id] }}
              >
                <span className="absolute top-2 left-2.5 w-5 h-1.5 rounded-full bg-emerald-400/90" />
                <span className="absolute top-2 right-2.5 w-3 h-1.5 rounded-full bg-slate-600" />
                <span className="pb-1.5 text-[11px] font-semibold text-slate-200 truncate">{t(BG_LABEL[id])}</span>
                {on && <Check className="absolute bottom-2 right-2 w-3.5 h-3.5 text-emerald-400" />}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Swatch({ color, gradient, label, selected, badge, icon, onSelect }: {
  color: string;
  gradient?: boolean;
  label: string;
  selected: boolean;
  badge?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      title={label}
      onClick={onSelect}
      className="flex flex-col items-center gap-1 cursor-pointer active:scale-95 transition-transform"
    >
      <span
        className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
          selected ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900" : "ring-1 ring-white/10"
        }`}
        style={{ background: color, boxShadow: selected && !gradient ? `0 0 14px ${color}88` : undefined }}
      >
        {selected ? <Check className="w-5 h-5 text-slate-950" strokeWidth={3} /> : icon}
      </span>
      <span className={`text-[10px] leading-tight text-center ${selected ? "text-white font-semibold" : "text-slate-400"}`}>
        {badge ?? label}
      </span>
    </button>
  );
}
