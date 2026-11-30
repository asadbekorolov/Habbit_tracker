// IDROK 2D personaj — qatlamli "Paper-Doll" dvigateli (SVG, 0 ms reaktiv).
//
//  1-qatlam  Aura va poydevor (g'alabada 900 ms halqa)
//  2-qatlam  Tana: jins (male/female) + BMI qomati (slim/athletic/robust)
//  3-qatlam  Kiyim slotlari: head / top / bottom / shoes (bo'sh slot — asosiy sport kiyimi)
//  4-qatlam  Kontekst va emotsiya: idle, shoe_tie, morning_stretch, resting, celebrate
//
// Hamma qism bitta skelet nuqtalariga (utils/characterRig) chiziladi, shuning
// uchun kiyim har qanday pozada tanaga yopishib turadi. public/assets/character/2d/
// ga PNG/WebP qo'yilsa (manifest.json), o'sha qatlam rasm bilan almashtiriladi.
import { memo, useId, useMemo } from "react";
import type { BodyTier, CharacterPose, Gender } from "../../utils/characterState";
import type { Loadout, WearableId, WearableSlot } from "../../utils/wearables";
import { bodyDims, CX, lerp, solveRig, type BodyDims, type FaceMode, type Limb, type Pt, type Rig } from "../../utils/characterRig";
import { bodyLayerKey, resolveLayer, useCharacterManifest, wearableLayerKey, type CharacterManifest } from "../../utils/characterAssets";

export type CharacterVariant = "full" | "bust" | "avatar";

export interface IdrokCharacter2DProps {
  gender: Gender;
  bodyTier: BodyTier;
  loadout: Loadout;
  pose: CharacterPose;
  variant?: CharacterVariant;
  /** Qo'lda kesish (masalan do'kondagi slot ko'rinishi) */
  viewBox?: string;
  /** Aura va poydevor (faqat full) */
  aura?: boolean;
  /** Har oshganda g'alaba halqasi qaytadan yonadi */
  celebrateKey?: number;
  /** false — butunlay harakatsiz (kichik eskizlar) */
  animate?: boolean;
  className?: string;
  title?: string;
}

// ─── Ranglar ────────────────────────────────────────────────────────────
const INK = "#0a0f1a";
const SKIN = "#f1c6a0";
const SKIN_SHADE = "#d99f76";
const HAIR: Record<Gender, string> = { male: "#1b2232", female: "#2b1c18" };
const HAIR_HI: Record<Gender, string> = { male: "#2d3a52", female: "#4a3128" };
const EMERALD = "#10b981";
const EMERALD_DARK = "#047857";
const MOUTH = "#7f1d1d";

interface Cloth { base: string; shade: string; accent: string }

const TOP_STYLE: Record<"base" | "top_tshirt" | "top_singlet" | "top_hoodie", Cloth> = {
  base:        { base: "#334155", shade: "#1e293b", accent: "#475569" },
  top_tshirt:  { base: "#10b981", shade: "#047857", accent: "#ecfdf5" },
  top_singlet: { base: "#38bdf8", shade: "#0369a1", accent: "#f8fafc" },
  top_hoodie:  { base: "#1f2937", shade: "#111827", accent: "#34d399" },
};
const BOTTOM_STYLE: Record<"base" | "bottom_shorts" | "bottom_joggers", Cloth> = {
  base:           { base: "#1e293b", shade: "#0f172a", accent: "#334155" },
  bottom_shorts:  { base: "#0f172a", shade: "#020617", accent: "#10b981" },
  bottom_joggers: { base: "#4b5563", shade: "#374151", accent: "#e5e7eb" },
};
const SHOE_STYLE: Record<"base" | "shoes_basic" | "shoes_neon", Cloth> = {
  base:        { base: "#64748b", shade: "#475569", accent: "#cbd5e1" },
  shoes_basic: { base: "#f1f5f9", shade: "#cbd5e1", accent: "#94a3b8" },
  shoes_neon:  { base: "#0f172a", shade: "#020617", accent: "#34d399" },
};

// ─── Kesish (viewBox) ───────────────────────────────────────────────────
export const SLOT_VIEWBOX: Record<WearableSlot, string> = {
  head: "58 56 84 68",
  top: "50 104 100 92",
  bottom: "56 172 88 92",
  shoes: "56 236 88 54",
};

function rotateAround(p: Pt, c: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const x = p.x - c.x;
  const y = p.y - c.y;
  return { x: c.x + x * Math.cos(r) - y * Math.sin(r), y: c.y + x * Math.sin(r) + y * Math.cos(r) };
}

function variantViewBox(variant: CharacterVariant, rig: Rig): string {
  if (variant === "full") return "0 30 200 268";
  const h = rotateAround(rig.head, rig.hip, rig.spec.lean);
  if (variant === "avatar") return `${(h.x - 36).toFixed(1)} ${(h.y - 31).toFixed(1)} 72 72`;
  return `${(h.x - 58).toFixed(1)} ${(h.y - 36).toFixed(1)} 116 96`;
}

// ─── Kichik yordamchilar ────────────────────────────────────────────────
const f = (n: number) => n.toFixed(1);

/** Kontur + rang: tanaga yopishgan "kapsula" bo'g'in */
function Seg({ a, b, w, color, outline = true }: { a: Pt; b: Pt; w: number; color: string; outline?: boolean }) {
  return (
    <>
      {outline && <line x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} stroke={INK} strokeWidth={w + 2} strokeLinecap="round" />}
      <line x1={f(a.x)} y1={f(a.y)} x2={f(b.x)} y2={f(b.y)} stroke={color} strokeWidth={w} strokeLinecap="round" />
    </>
  );
}

/**
 * Ikki bo'g'in (son+boldir, yelka+bilak): avval ikkala kontur, keyin ranglar —
 * tizza va tirsakda chok halqasi qolmaydi.
 */
function Chain({ pts, widths, color, hand }: { pts: Pt[]; widths: number[]; color: string; hand?: number }) {
  const segs = widths.map((w, i) => ({ a: pts[i], b: pts[i + 1], w }));
  const end = pts[pts.length - 1];
  return (
    <>
      {segs.map((s, i) => <line key={`o${i}`} x1={f(s.a.x)} y1={f(s.a.y)} x2={f(s.b.x)} y2={f(s.b.y)} stroke={INK} strokeWidth={s.w + 2} strokeLinecap="round" />)}
      {hand !== undefined && <circle cx={f(end.x)} cy={f(end.y)} r={f(hand + 1)} fill={INK} />}
      {segs.map((s, i) => <line key={`c${i}`} x1={f(s.a.x)} y1={f(s.a.y)} x2={f(s.b.x)} y2={f(s.b.y)} stroke={color} strokeWidth={s.w} strokeLinecap="round" />)}
      {hand !== undefined && <circle cx={f(end.x)} cy={f(end.y)} r={f(hand)} fill={color} />}
    </>
  );
}

function torsoPath(d: BodyDims, sY: number, hY: number, inflate = 0, bottomExtra = 2): string {
  const s = d.sh + inflate;
  const w = d.wa + inflate;
  const h = d.hp + inflate;
  const top = sY - 1 - inflate * 0.4;
  const waistY = sY + (hY - sY) * 0.62;
  const bot = hY + bottomExtra;
  return [
    `M ${f(CX - s + 6)} ${f(top)}`,
    `Q ${CX} ${f(top - 3)} ${f(CX + s - 6)} ${f(top)}`,
    `Q ${f(CX + s + 1)} ${f(top + 1)} ${f(CX + s)} ${f(top + 10)}`,
    `C ${f(CX + s - 1)} ${f(top + 22)} ${f(CX + w + 1)} ${f(waistY - 10)} ${f(CX + w)} ${f(waistY)}`,
    `C ${f(CX + w - 0.5)} ${f(waistY + 8)} ${f(CX + h)} ${f(bot - 10)} ${f(CX + h)} ${f(bot)}`,
    `L ${f(CX - h)} ${f(bot)}`,
    `C ${f(CX - h)} ${f(bot - 10)} ${f(CX - w + 0.5)} ${f(waistY + 8)} ${f(CX - w)} ${f(waistY)}`,
    `C ${f(CX - w - 1)} ${f(waistY - 10)} ${f(CX - s + 1)} ${f(top + 22)} ${f(CX - s)} ${f(top + 10)}`,
    `Q ${f(CX - s - 1)} ${f(top + 1)} ${f(CX - s + 6)} ${f(top)} Z`,
  ].join(" ");
}

function singletPath(d: BodyDims, sY: number, hY: number): string {
  const s = d.sh + 1;
  const w = d.wa + 1;
  const h = d.hp + 1;
  const top = sY - 0.5;
  const waistY = sY + (hY - sY) * 0.62;
  const bot = hY + 2;
  const strap = Math.min(16, s - 6);
  return [
    `M ${f(CX - 9)} ${f(top + 1)}`,
    `Q ${CX} ${f(top + 12)} ${f(CX + 9)} ${f(top + 1)}`,
    `L ${f(CX + strap)} ${f(top + 0.5)}`,
    `C ${f(CX + strap + 1)} ${f(top + 10)} ${f(CX + s - 3)} ${f(top + 16)} ${f(CX + s - 1.5)} ${f(top + 21)}`,
    `C ${f(CX + s - 2)} ${f(top + 27)} ${f(CX + w + 1)} ${f(waistY - 8)} ${f(CX + w)} ${f(waistY)}`,
    `C ${f(CX + w - 0.5)} ${f(waistY + 8)} ${f(CX + h)} ${f(bot - 10)} ${f(CX + h)} ${f(bot)}`,
    `L ${f(CX - h)} ${f(bot)}`,
    `C ${f(CX - h)} ${f(bot - 10)} ${f(CX - w + 0.5)} ${f(waistY + 8)} ${f(CX - w)} ${f(waistY)}`,
    `C ${f(CX - w - 1)} ${f(waistY - 8)} ${f(CX - s + 2)} ${f(top + 27)} ${f(CX - s + 1.5)} ${f(top + 21)}`,
    `C ${f(CX - s + 3)} ${f(top + 16)} ${f(CX - strap - 1)} ${f(top + 10)} ${f(CX - strap)} ${f(top + 0.5)} Z`,
  ].join(" ");
}

// ─── 1-qatlam: aura va poydevor ─────────────────────────────────────────
function AuraBack({ uid, animate }: { uid: string; animate: boolean }) {
  return (
    <g aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={EMERALD} stopOpacity="0.32" />
          <stop offset="55%" stopColor={EMERALD} stopOpacity="0.1" />
          <stop offset="100%" stopColor={EMERALD} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-ped`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.55" />
          <stop offset="100%" stopColor={EMERALD} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={CX} cy={170} r={104} fill={`url(#${uid}-aura)`} className={animate ? "idk-aura" : undefined} />
      <ellipse cx={CX} cy={286} rx={62} ry={10} fill="#0b1220" stroke="rgba(16,185,129,0.45)" strokeWidth={1.2} />
      <ellipse cx={CX} cy={285} rx={44} ry={6} fill={`url(#${uid}-ped)`} />
    </g>
  );
}

function CelebrateRing({ celebrateKey }: { celebrateKey: number }) {
  return (
    <g key={celebrateKey} aria-hidden="true">
      <ellipse cx={CX} cy={286} rx={58} ry={10} fill="none" stroke="#34d399" strokeWidth={3} className="idk-ring" />
      <circle cx={CX} cy={165} r={86} fill="none" stroke="rgba(52,211,153,0.55)" strokeWidth={2.5} className="idk-ring" />
      <circle cx={CX} cy={165} r={100} fill="rgba(16,185,129,0.14)" className="idk-flash" />
    </g>
  );
}

// ─── 2-qatlam: tana ─────────────────────────────────────────────────────
function Legs({ rig }: { rig: Rig }) {
  const d = rig.dims;
  return (
    <g>
      {rig.legs.map((l, i) => (
        <Chain key={i} pts={[l.root, l.mid, l.end]} widths={[d.thigh, d.shin]} color={SKIN} />
      ))}
    </g>
  );
}

function Arm({ limb, d }: { limb: Limb; d: BodyDims }) {
  return (
    <Chain pts={[limb.root, limb.mid, limb.end]} widths={[d.arm, d.fore]} color={SKIN} hand={d.fore * 0.62} />
  );
}

// ─── 3-qatlam: kiyimlar ─────────────────────────────────────────────────
function Shoes({ rig, item }: { rig: Rig; item: WearableId | null }) {
  const key = item === "shoes_basic" || item === "shoes_neon" ? item : "base";
  const c = SHOE_STYLE[key];
  const neon = key === "shoes_neon";
  return (
    <g>
      {rig.legs.map((l, i) => {
        const side = i === 0 ? -1 : 1;
        const x = l.end.x + side * 1.5;
        const y = l.end.y;
        const body = `M ${f(x - 9)} ${f(y + 1)} C ${f(x - 10)} ${f(y - 6)} ${f(x + 10)} ${f(y - 6)} ${f(x + 9)} ${f(y + 1)} L ${f(x + 11)} ${f(y + 7)} Q ${f(x + 11.5)} ${f(y + 10.5)} ${f(x + 8)} ${f(y + 10.5)} L ${f(x - 8)} ${f(y + 10.5)} Q ${f(x - 11.5)} ${f(y + 10.5)} ${f(x - 11)} ${f(y + 7)} Z`;
        return (
          <g key={i}>
            {neon && <ellipse cx={f(x)} cy={f(y + 11)} rx={15} ry={4} fill="#34d399" opacity={0.35} />}
            <path d={body} fill={c.base} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
            <path d={`M ${f(x - 11)} ${f(y + 7.4)} L ${f(x + 11)} ${f(y + 7.4)}`} stroke={neon ? c.accent : c.shade} strokeWidth={3} strokeLinecap="round" />
            {key !== "base" && (
              <path d={`M ${f(x - 4)} ${f(y - 2.4)} L ${f(x + 4)} ${f(y - 2.4)} M ${f(x - 4.5)} ${f(y + 0.4)} L ${f(x + 4.5)} ${f(y + 0.4)}`} stroke={neon ? c.accent : c.accent} strokeWidth={1.1} strokeLinecap="round" />
            )}
            {neon && <path d={`M ${f(x + side * 3)} ${f(y + 4.5)} L ${f(x + side * 9)} ${f(y + 2)}`} stroke={c.accent} strokeWidth={1.6} strokeLinecap="round" />}
          </g>
        );
      })}
    </g>
  );
}

function Bottom({ rig, item }: { rig: Rig; item: WearableId | null }) {
  const key = item === "bottom_shorts" || item === "bottom_joggers" ? item : "base";
  const c = BOTTOM_STYLE[key];
  const d = rig.dims;
  const hY = rig.hip.y;
  const long = key === "bottom_joggers";
  const pelvis = `M ${f(CX - d.hp - 1.5)} ${f(hY - 6)} L ${f(CX + d.hp + 1.5)} ${f(hY - 6)} L ${f(CX + d.hp + 2)} ${f(hY + 9)} Q ${CX} ${f(hY + 15)} ${f(CX - d.hp - 2)} ${f(hY + 9)} Z`;
  return (
    <g>
      {rig.legs.map((l, i) => {
        const knee = long ? l.mid : lerp(l.root, l.mid, 0.56);
        const side = i === 0 ? -1 : 1;
        return (
          <g key={i}>
            {long
              ? <Chain pts={[l.root, l.mid, lerp(l.mid, l.end, 0.9)]} widths={[d.thigh + 5, d.shin + 4.5]} color={c.base} />
              : <Seg a={l.root} b={knee} w={d.thigh + 5} color={c.base} />}
            {long && <Seg a={lerp(l.mid, l.end, 0.84)} b={lerp(l.mid, l.end, 0.92)} w={d.shin + 5} color={c.shade} outline={false} />}
            {/* yon chiziq */}
            <line
              x1={f(l.root.x + side * (d.thigh * 0.5 + 1))} y1={f(l.root.y)}
              x2={f(knee.x + side * (d.thigh * 0.5 + 1))} y2={f(knee.y)}
              stroke={c.accent} strokeWidth={1.6} strokeLinecap="round" opacity={key === "base" ? 0 : 0.95}
            />
          </g>
        );
      })}
      <path d={pelvis} fill={c.base} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      <path d={`M ${f(CX - d.hp - 1.5)} ${f(hY - 3.5)} L ${f(CX + d.hp + 1.5)} ${f(hY - 3.5)}`} stroke={c.shade} strokeWidth={3.5} />
    </g>
  );
}

function TopTorso({ rig, item, gender }: { rig: Rig; item: WearableId | null; gender: Gender }) {
  const d = rig.dims;
  const sY = rig.shoulderY;
  const hY = rig.hip.y;
  const key = item === "top_tshirt" || item === "top_singlet" || item === "top_hoodie" ? item : "base";
  const c = TOP_STYLE[key];
  const chest = gender === "female"
    ? <path d={`M ${f(CX - 13)} ${f(sY + 19)} Q ${f(CX - 7)} ${f(sY + 26)} ${f(CX - 1.5)} ${f(sY + 20)} M ${f(CX + 13)} ${f(sY + 19)} Q ${f(CX + 7)} ${f(sY + 26)} ${f(CX + 1.5)} ${f(sY + 20)}`} stroke={c.shade} strokeWidth={1.3} fill="none" opacity={0.6} />
    : null;

  if (key === "top_singlet") {
    return (
      <g>
        <path d={singletPath(d, sY, hY)} fill={c.base} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
        {chest}
        <rect x={CX - 10} y={sY + 24} width={20} height={14} rx={2.5} fill={c.accent} stroke={INK} strokeWidth={0.8} />
        <text x={CX} y={sY + 34.2} textAnchor="middle" fontFamily="'Geist Mono', ui-monospace, monospace" fontWeight={700} fontSize={8.5} fill="#0f172a">21</text>
      </g>
    );
  }

  const hoodie = key === "top_hoodie";
  return (
    <g>
      <path d={torsoPath(d, sY, hY, hoodie ? 2.6 : 1.3, hoodie ? 5 : 2)} fill={c.base} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
      {chest}
      {hoodie ? (
        <>
          <path d={`M ${f(CX - 14)} ${f(hY - 15)} L ${f(CX + 14)} ${f(hY - 15)} L ${f(CX + 17)} ${f(hY - 2)} L ${f(CX - 17)} ${f(hY - 2)} Z`} fill={c.shade} opacity={0.9} />
          <path d={`M ${f(CX - d.hp - 3)} ${f(hY + 3)} L ${f(CX + d.hp + 3)} ${f(hY + 3)}`} stroke={c.shade} strokeWidth={4.5} strokeLinecap="round" />
          <path d={`M ${f(CX - 4)} ${f(sY + 3)} L ${f(CX - 5)} ${f(sY + 20)} M ${f(CX + 4)} ${f(sY + 3)} L ${f(CX + 5)} ${f(sY + 20)}`} stroke={c.accent} strokeWidth={1.4} strokeLinecap="round" />
          <circle cx={CX - 5} cy={sY + 21} r={1.4} fill={c.accent} />
          <circle cx={CX + 5} cy={sY + 21} r={1.4} fill={c.accent} />
        </>
      ) : (
        <>
          <path d={`M ${f(CX - 8)} ${f(sY + 0.5)} Q ${CX} ${f(sY + 8)} ${f(CX + 8)} ${f(sY + 0.5)}`} stroke={c.shade} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          {key === "top_tshirt" && (
            <path d={`M ${f(CX + 6)} ${f(sY + 17)} l 3 3.2 l 6 -6.4`} stroke={c.accent} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </>
      )}
    </g>
  );
}

function Sleeves({ rig, item }: { rig: Rig; item: WearableId | null }) {
  const key = item === "top_tshirt" || item === "top_singlet" || item === "top_hoodie" ? item : "base";
  if (key === "top_singlet") return null;
  const c = TOP_STYLE[key];
  const d = rig.dims;
  const hoodie = key === "top_hoodie";
  return (
    <g>
      {rig.arms.map((a, i) =>
        hoodie ? (
          <g key={i}>
            <Chain pts={[a.root, a.mid, lerp(a.mid, a.end, 0.84)]} widths={[d.arm + 5, d.fore + 5]} color={c.base} />
            <Seg a={lerp(a.mid, a.end, 0.76)} b={lerp(a.mid, a.end, 0.86)} w={d.fore + 5.5} color={c.shade} outline={false} />
          </g>
        ) : (
          <g key={i}>
            <Seg a={a.root} b={lerp(a.root, a.mid, 0.46)} w={d.arm + 4} color={c.base} />
            <Seg a={lerp(a.root, a.mid, 0.4)} b={lerp(a.root, a.mid, 0.47)} w={d.arm + 4.2} color={c.shade} outline={false} />
          </g>
        ),
      )}
    </g>
  );
}

// ─── Bosh, soch va emotsiya ─────────────────────────────────────────────
function faceShape(hx: number, hy: number): string {
  return `M ${f(hx - 19.5)} ${f(hy - 2)} C ${f(hx - 19.5)} ${f(hy - 17)} ${f(hx - 11)} ${f(hy - 23)} ${hx} ${f(hy - 23)} C ${f(hx + 11)} ${f(hy - 23)} ${f(hx + 19.5)} ${f(hy - 17)} ${f(hx + 19.5)} ${f(hy - 2)} C ${f(hx + 19.5)} ${f(hy + 9)} ${f(hx + 12)} ${f(hy + 18)} ${hx} ${f(hy + 21)} C ${f(hx - 12)} ${f(hy + 18)} ${f(hx - 19.5)} ${f(hy + 9)} ${f(hx - 19.5)} ${f(hy - 2)} Z`;
}

function BackHair({ hx, hy, gender }: { hx: number; hy: number; gender: Gender }) {
  if (gender !== "female") return null;
  const c = HAIR.female;
  return (
    <g>
      <path d={`M ${f(hx + 9)} ${f(hy - 22)} C ${f(hx + 33)} ${f(hy - 25)} ${f(hx + 35)} ${f(hy + 6)} ${f(hx + 27)} ${f(hy + 30)} C ${f(hx + 25)} ${f(hy + 14)} ${f(hx + 21)} ${f(hy - 2)} ${f(hx + 8)} ${f(hy - 11)} Z`} fill={c} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      <path d={`M ${f(hx + 18)} ${f(hy - 14)} C ${f(hx + 26)} ${f(hy - 8)} ${f(hx + 27)} ${f(hy + 8)} ${f(hx + 25)} ${f(hy + 20)}`} stroke={HAIR_HI.female} strokeWidth={1.4} fill="none" opacity={0.8} />
    </g>
  );
}

function Eyes({ hx, hy, mode, animate }: { hx: number; hy: number; mode: FaceMode; animate: boolean }) {
  const y = hy + 2;
  const xs = [hx - 8, hx + 8];
  if (mode === "joy") {
    return <g>{xs.map((x) => <path key={x} d={`M ${f(x - 3.8)} ${f(y + 1.6)} Q ${x} ${f(y - 3.8)} ${f(x + 3.8)} ${f(y + 1.6)}`} stroke={INK} strokeWidth={1.9} fill="none" strokeLinecap="round" />)}</g>;
  }
  if (mode === "calm") {
    return <g>{xs.map((x) => <path key={x} d={`M ${f(x - 3.8)} ${f(y - 0.5)} Q ${x} ${f(y + 3.2)} ${f(x + 3.8)} ${f(y - 0.5)}`} stroke={INK} strokeWidth={1.7} fill="none" strokeLinecap="round" />)}</g>;
  }
  if (mode === "sleepy") {
    return (
      <g>
        {xs.map((x) => (
          <g key={x}>
            <path d={`M ${f(x - 3.8)} ${f(y + 1.2)} Q ${x} ${f(y + 2.6)} ${f(x + 3.8)} ${f(y + 1.2)}`} stroke={INK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
            <path d={`M ${f(x - 3)} ${f(y + 3.6)} Q ${x} ${f(y + 4.6)} ${f(x + 3)} ${f(y + 3.6)}`} stroke={SKIN_SHADE} strokeWidth={1} fill="none" strokeLinecap="round" />
          </g>
        ))}
      </g>
    );
  }
  const down = mode === "focus" ? 1.4 : 0;
  return (
    <g className={animate ? "idk-blink" : undefined}>
      {xs.map((x) => (
        <g key={x}>
          <ellipse cx={f(x)} cy={f(y)} rx={3.4} ry={4.4} fill={INK} />
          <ellipse cx={f(x)} cy={f(y + 0.6 + down * 0.5)} rx={2.5} ry={3.3} fill={EMERALD_DARK} />
          <circle cx={f(x)} cy={f(y + 0.9 + down)} r={1.35} fill={INK} />
          <circle cx={f(x - 1.1)} cy={f(y - 1.7 + down * 0.4)} r={1.25} fill="#fff" />
          <circle cx={f(x + 1.2)} cy={f(y + 1.8)} r={0.6} fill="#fff" opacity={0.75} />
          <path d={`M ${f(x - 4.2)} ${f(y - 3.4)} Q ${x} ${f(y - 6.2)} ${f(x + 4.2)} ${f(y - 3.6)}`} stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function Mouth({ hx, hy, mode }: { hx: number; hy: number; mode: FaceMode }) {
  const y = hy + 11;
  switch (mode) {
    case "joy":
      return (
        <g>
          <path d={`M ${f(hx - 5.2)} ${f(y - 0.6)} Q ${hx} ${f(y + 8)} ${f(hx + 5.2)} ${f(y - 0.6)} Z`} fill={MOUTH} stroke={INK} strokeWidth={0.9} strokeLinejoin="round" />
          <ellipse cx={hx} cy={f(y + 3.6)} rx={2.6} ry={1.5} fill="#f87171" />
        </g>
      );
    case "sleepy":
      return <ellipse cx={hx} cy={f(y + 1.2)} rx={2.5} ry={3.2} fill={MOUTH} stroke={INK} strokeWidth={0.9} />;
    case "focus":
      return <path d={`M ${f(hx - 3)} ${f(y + 1)} Q ${hx} ${f(y + 0.2)} ${f(hx + 3)} ${f(y + 0.6)}`} stroke={MOUTH} strokeWidth={1.4} fill="none" strokeLinecap="round" />;
    default:
      return <path d={`M ${f(hx - 4)} ${f(y)} Q ${hx} ${f(y + 3.6)} ${f(hx + 4)} ${f(y)}`} stroke={MOUTH} strokeWidth={1.5} fill="none" strokeLinecap="round" />;
  }
}

function Brows({ hx, hy, mode, color }: { hx: number; hy: number; mode: FaceMode; color: string }) {
  const lift = mode === "joy" ? -1.6 : mode === "sleepy" ? 1 : 0;
  const y = hy - 5.5 + lift;
  const tilt = mode === "focus" ? 1.4 : 0;
  return (
    <path
      d={`M ${f(hx - 12)} ${f(y)} L ${f(hx - 5)} ${f(y - 0.8 + tilt)} M ${f(hx + 12)} ${f(y)} L ${f(hx + 5)} ${f(y - 0.8 + tilt)}`}
      stroke={color} strokeWidth={1.8} strokeLinecap="round"
    />
  );
}

function FrontHair({ hx, hy, gender }: { hx: number; hy: number; gender: Gender }) {
  const c = HAIR[gender];
  const d = gender === "male"
    ? `M ${f(hx - 20.5)} ${f(hy + 2)} C ${f(hx - 22.5)} ${f(hy - 15)} ${f(hx - 12)} ${f(hy - 26)} ${f(hx + 1)} ${f(hy - 26)} C ${f(hx + 14)} ${f(hy - 26)} ${f(hx + 22.5)} ${f(hy - 15)} ${f(hx + 20.5)} ${f(hy + 2)} L ${f(hx + 18.4)} ${f(hy - 5)} C ${f(hx + 16.5)} ${f(hy - 10)} ${f(hx + 12.5)} ${f(hy - 12.5)} ${f(hx + 8)} ${f(hy - 12.5)} L ${f(hx + 8.6)} ${f(hy - 6)} L ${f(hx + 3)} ${f(hy - 12)} L ${f(hx + 1)} ${f(hy - 5.6)} L ${f(hx - 4)} ${f(hy - 11.6)} L ${f(hx - 6.4)} ${f(hy - 5)} L ${f(hx - 10)} ${f(hy - 11)} C ${f(hx - 14)} ${f(hy - 9.5)} ${f(hx - 17)} ${f(hy - 6)} ${f(hx - 18.2)} ${f(hy - 2.5)} Z`
    : `M ${f(hx - 20.8)} ${f(hy + 7)} C ${f(hx - 23.5)} ${f(hy - 15)} ${f(hx - 11)} ${f(hy - 27)} ${f(hx + 1)} ${f(hy - 27)} C ${f(hx + 14)} ${f(hy - 27)} ${f(hx + 23.5)} ${f(hy - 15)} ${f(hx + 20.8)} ${f(hy + 7)} C ${f(hx + 19.4)} ${f(hy - 2)} ${f(hx + 16.5)} ${f(hy - 9)} ${f(hx + 10.5)} ${f(hy - 11.5)} C ${f(hx + 5)} ${f(hy - 7)} ${f(hx - 2)} ${f(hy - 6)} ${f(hx - 8.5)} ${f(hy - 9.5)} C ${f(hx - 12.5)} ${f(hy - 6.5)} ${f(hx - 15.5)} ${f(hy - 2)} ${f(hx - 17.4)} ${f(hy + 6)} Z`;
  return (
    <g>
      <path d={d} fill={c} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
      <path d={`M ${f(hx - 9)} ${f(hy - 20.5)} Q ${hx} ${f(hy - 24)} ${f(hx + 9)} ${f(hy - 20.5)}`} stroke={HAIR_HI[gender]} strokeWidth={2} fill="none" strokeLinecap="round" />
      {gender === "female" && <circle cx={f(hx + 15)} cy={f(hy - 19)} r={2.4} fill={EMERALD} stroke={INK} strokeWidth={0.8} />}
    </g>
  );
}

function HeadItem({ hx, hy, item, uid }: { hx: number; hy: number; item: WearableId | null; uid: string }) {
  if (item === "head_cap") {
    return (
      <g>
        <path d={`M ${f(hx - 21)} ${f(hy - 6)} C ${f(hx - 21)} ${f(hy - 25)} ${f(hx - 11)} ${f(hy - 31.5)} ${hx} ${f(hy - 31.5)} C ${f(hx + 11)} ${f(hy - 31.5)} ${f(hx + 21)} ${f(hy - 25)} ${f(hx + 21)} ${f(hy - 6)} Z`} fill={EMERALD} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
        <path d={`M ${hx} ${f(hy - 31)} L ${hx} ${f(hy - 8)}`} stroke={EMERALD_DARK} strokeWidth={1} opacity={0.7} />
        <path d={`M ${f(hx - 5)} ${f(hy - 21)} l 3.2 3.4 l 6.6 -7`} stroke="#ecfdf5" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M ${f(hx - 23)} ${f(hy - 7)} Q ${hx} ${f(hy - 13)} ${f(hx + 23)} ${f(hy - 7)} Q ${f(hx + 24.5)} ${f(hy - 2)} ${f(hx + 18)} ${f(hy - 2.4)} Q ${hx} ${f(hy - 6.4)} ${f(hx - 18)} ${f(hy - 2.4)} Q ${f(hx - 24.5)} ${f(hy - 2)} ${f(hx - 23)} ${f(hy - 7)} Z`} fill={EMERALD_DARK} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
        <circle cx={hx} cy={f(hy - 31.5)} r={1.8} fill={EMERALD_DARK} stroke={INK} strokeWidth={0.8} />
      </g>
    );
  }
  if (item === "head_glasses") {
    const y = hy + 2;
    const lens = (s: -1 | 1) => {
      const o = (n: number) => f(hx + s * n);
      return `M ${o(16)} ${f(y - 2)} Q ${o(16)} ${f(y - 4.5)} ${o(12)} ${f(y - 4.5)} L ${o(3)} ${f(y - 4.5)} Q ${o(1.4)} ${f(y - 4.5)} ${o(1.6)} ${f(y - 2)} L ${o(2.6)} ${f(y + 3)} Q ${o(3.2)} ${f(y + 5.2)} ${o(6)} ${f(y + 5.2)} L ${o(12)} ${f(y + 5.2)} Q ${o(16)} ${f(y + 5.2)} ${o(16)} ${f(y + 1)} Z`;
    };
    return (
      <g>
        <defs>
          <linearGradient id={`${uid}-lens`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="60%" stopColor="#0e7490" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <path d={`M ${f(hx - 16)} ${f(y - 2.5)} L ${f(hx - 20.5)} ${f(y - 1)} M ${f(hx + 16)} ${f(y - 2.5)} L ${f(hx + 20.5)} ${f(y - 1)}`} stroke={INK} strokeWidth={2} strokeLinecap="round" />
        <path d={lens(-1)} fill={`url(#${uid}-lens)`} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
        <path d={lens(1)} fill={`url(#${uid}-lens)`} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
        <path d={`M ${f(hx - 1.6)} ${f(y - 2.6)} Q ${hx} ${f(y - 3.8)} ${f(hx + 1.6)} ${f(y - 2.6)}`} stroke={INK} strokeWidth={1.6} fill="none" />
        <path d={`M ${f(hx - 13)} ${f(y - 2.6)} L ${f(hx - 9)} ${f(y - 2.6)} M ${f(hx + 5)} ${f(y - 2.6)} L ${f(hx + 9)} ${f(y - 2.6)}`} stroke="#fff" strokeWidth={1.1} strokeLinecap="round" opacity={0.75} />
      </g>
    );
  }
  if (item === "head_headphones") {
    return (
      <g>
        <path d={`M ${f(hx - 22.5)} ${f(hy + 1)} C ${f(hx - 25)} ${f(hy - 31)} ${f(hx + 25)} ${f(hy - 31)} ${f(hx + 22.5)} ${f(hy + 1)}`} stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d={`M ${f(hx - 22.5)} ${f(hy + 1)} C ${f(hx - 25)} ${f(hy - 31)} ${f(hx + 25)} ${f(hy - 31)} ${f(hx + 22.5)} ${f(hy + 1)}`} stroke="#1f2937" strokeWidth={3} fill="none" strokeLinecap="round" />
        {([-1, 1] as const).map((s) => (
          <g key={s}>
            <rect x={f(hx + s * 22.5 - 5)} y={f(hy - 7)} width={10} height={16} rx={4} fill="#111827" stroke={INK} strokeWidth={1.2} />
            <rect x={f(hx + s * 22.5 - 2)} y={f(hy - 4)} width={4} height={10} rx={2} fill={EMERALD} />
          </g>
        ))}
      </g>
    );
  }
  return null;
}

function Head({ rig, gender, headItem, animate, uid }: { rig: Rig; gender: Gender; headItem: WearableId | null; animate: boolean; uid: string }) {
  const { x: hx, y: hy } = rig.head;
  const mode = rig.spec.face;
  const blush = mode === "joy" || mode === "calm" || mode === "smile";
  return (
    <g>
      <circle cx={f(hx - 19.5)} cy={f(hy + 1.5)} r={4} fill={SKIN} stroke={INK} strokeWidth={1.1} />
      <circle cx={f(hx + 19.5)} cy={f(hy + 1.5)} r={4} fill={SKIN} stroke={INK} strokeWidth={1.1} />
      <path d={faceShape(hx, hy)} fill={SKIN} stroke={INK} strokeWidth={1.3} strokeLinejoin="round" />
      {blush && (
        <g opacity={mode === "joy" ? 0.55 : 0.32}>
          <ellipse cx={f(hx - 11)} cy={f(hy + 8.5)} rx={3.2} ry={1.7} fill="#fb7185" />
          <ellipse cx={f(hx + 11)} cy={f(hy + 8.5)} rx={3.2} ry={1.7} fill="#fb7185" />
        </g>
      )}
      <Eyes hx={hx} hy={hy} mode={mode} animate={animate} />
      <path d={`M ${f(hx + 0.6)} ${f(hy + 5.2)} L ${f(hx - 0.6)} ${f(hy + 7.2)}`} stroke={SKIN_SHADE} strokeWidth={1.2} strokeLinecap="round" />
      <Mouth hx={hx} hy={hy} mode={mode} />
      <FrontHair hx={hx} hy={hy} gender={gender} />
      <Brows hx={hx} hy={hy} mode={mode} color={HAIR[gender]} />
      <HeadItem hx={hx} hy={hy} item={headItem} uid={uid} />
    </g>
  );
}

// ─── 4-qatlam: holat effektlari ─────────────────────────────────────────
function Sparkle({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return <path d={`M ${f(x)} ${f(y - s)} Q ${f(x + s * 0.18)} ${f(y - s * 0.18)} ${f(x + s)} ${f(y)} Q ${f(x + s * 0.18)} ${f(y + s * 0.18)} ${f(x)} ${f(y + s)} Q ${f(x - s * 0.18)} ${f(y + s * 0.18)} ${f(x - s)} ${f(y)} Q ${f(x - s * 0.18)} ${f(y - s * 0.18)} ${f(x)} ${f(y - s)} Z`} fill={color} />;
}

function PoseFx({ rig, animate }: { rig: Rig; animate: boolean }) {
  const pose = rig.spec.face;
  if (pose === "joy") {
    return (
      <g className={animate ? "idk-flash" : undefined}>
        <Sparkle x={CX - 52} y={70} s={6} color="#34d399" />
        <Sparkle x={CX + 54} y={84} s={5} color="#fbbf24" />
        <Sparkle x={CX + 38} y={44} s={4} color="#a7f3d0" />
        <Sparkle x={CX - 36} y={40} s={3.5} color="#fbbf24" />
      </g>
    );
  }
  if (pose === "sleepy") {
    const { x, y } = rig.head;
    return (
      <g fontFamily="'Geist Mono', ui-monospace, monospace" fontWeight={700} fill="#6ee7b7">
        <text x={x + 22} y={y - 20} fontSize={10} className={animate ? "idk-zzz" : undefined}>z</text>
        <text x={x + 29} y={y - 30} fontSize={7.5} className={animate ? "idk-zzz-2" : undefined}>z</text>
      </g>
    );
  }
  return null;
}

// ─── Rasm qatlamlari (manifest) ─────────────────────────────────────────
function RasterLayer({ href }: { href: string }) {
  return <image href={href} x={0} y={0} width={200} height={300} preserveAspectRatio="xMidYMid meet" />;
}

function layerOf(manifest: CharacterManifest | null, slot: WearableSlot, item: WearableId | null, pose: CharacterPose) {
  return item ? resolveLayer(manifest, wearableLayerKey(slot, item), pose) : null;
}

// ─── Komponent ──────────────────────────────────────────────────────────
function IdrokCharacter2DImpl({
  gender, bodyTier, loadout, pose, variant = "full", viewBox, aura, celebrateKey = 0,
  animate = true, className = "", title,
}: IdrokCharacter2DProps) {
  const rawId = useId();
  const uid = useMemo(() => `idk${rawId.replace(/[^a-zA-Z0-9]/g, "")}`, [rawId]);
  const manifest = useCharacterManifest();
  const dims = bodyDims(gender, bodyTier);
  const rig = useMemo(() => solveRig(pose, dims), [pose, dims]);
  const showAura = aura ?? variant === "full";

  const bodyImg = resolveLayer(manifest, bodyLayerKey(gender, bodyTier), pose);
  const img = {
    head: layerOf(manifest, "head", loadout.head, pose),
    top: layerOf(manifest, "top", loadout.top, pose),
    bottom: layerOf(manifest, "bottom", loadout.bottom, pose),
    shoes: layerOf(manifest, "shoes", loadout.shoes, pose),
  };

  const upperAnim = !animate ? undefined
    : pose === "morning_stretch" ? "idk-sway"
    : pose === "resting" ? "idk-breathe-slow"
    : pose === "shoe_tie" ? undefined
    : "idk-breathe";

  const { hip } = rig;
  const headTilt = `rotate(${rig.spec.headTilt} ${f(rig.neckTop.x)} ${f(rig.neckTop.y)})`;

  return (
    <svg
      viewBox={viewBox ?? variantViewBox(variant, rig)}
      className={`block select-none ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      preserveAspectRatio="xMidYMid meet"
    >
      {showAura && <AuraBack uid={uid} animate={animate} />}
      {showAura && celebrateKey > 0 && <CelebrateRing celebrateKey={celebrateKey} />}

      <g key={pose === "celebrate" ? `c${celebrateKey}` : "s"} className={animate && pose === "celebrate" ? "idk-hop" : undefined}>
        {/* Oyoqlar va pastki kiyim (dunyo koordinatasi) */}
        {bodyImg ? <RasterLayer href={bodyImg} /> : <Legs rig={rig} />}
        {img.shoes ? <RasterLayer href={img.shoes} /> : <Shoes rig={rig} item={loadout.shoes} />}
        {img.bottom ? <RasterLayer href={img.bottom} /> : <Bottom rig={rig} item={loadout.bottom} />}

        {/* Ustki tana: son markazi atrofida qiyshayadi */}
        <g transform={`rotate(${rig.spec.lean} ${f(hip.x)} ${f(hip.y)})`}>
          <g className={upperAnim} style={pose === "morning_stretch" ? { transformOrigin: `${hip.x}px ${hip.y}px` } : undefined}>
            <g transform={headTilt}><BackHair hx={rig.head.x} hy={rig.head.y} gender={gender} /></g>
            {!bodyImg && <path d={torsoPath(dims, rig.shoulderY, hip.y)} fill={SKIN} stroke={INK} strokeWidth={1.2} />}
            {img.top ? <RasterLayer href={img.top} /> : <TopTorso rig={rig} item={loadout.top} gender={gender} />}
            {loadout.top === "top_hoodie" && !img.top && (
              <path d={`M ${f(CX - 15)} ${f(rig.shoulderY + 1)} Q ${f(CX - 17)} ${f(rig.shoulderY - 8)} ${f(CX - 9)} ${f(rig.shoulderY - 10)} L ${f(CX + 9)} ${f(rig.shoulderY - 10)} Q ${f(CX + 17)} ${f(rig.shoulderY - 8)} ${f(CX + 15)} ${f(rig.shoulderY + 1)} Z`} fill={TOP_STYLE.top_hoodie.shade} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
            )}
            <g className={animate && pose === "shoe_tie" ? "idk-lace" : undefined}>
              {!bodyImg && rig.arms.map((a, i) => <Arm key={i} limb={a} d={dims} />)}
              {!img.top && <Sleeves rig={rig} item={loadout.top} />}
            </g>
            {!bodyImg && (
              <>
                <Seg a={{ x: CX, y: rig.shoulderY + 2 }} b={rig.neckTop} w={9} color={SKIN} />
                <path d={`M ${f(CX - 4.5)} ${f(rig.neckTop.y + 2)} Q ${CX} ${f(rig.neckTop.y + 5)} ${f(CX + 4.5)} ${f(rig.neckTop.y + 2)}`} stroke={SKIN_SHADE} strokeWidth={2} fill="none" />
              </>
            )}
            <g transform={headTilt}>
              {!bodyImg && <Head rig={rig} gender={gender} headItem={img.head ? null : loadout.head} animate={animate} uid={uid} />}
              {img.head && <RasterLayer href={img.head} />}
              {bodyImg && !img.head && <HeadItem hx={rig.head.x} hy={rig.head.y} item={loadout.head} uid={uid} />}
            </g>
          </g>
        </g>
        <PoseFx rig={rig} animate={animate} />
      </g>
    </svg>
  );
}

export const IdrokCharacter2D = memo(IdrokCharacter2DImpl);
