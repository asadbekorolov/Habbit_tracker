// Jins + BMI bo'yicha tayyor personaj rasmi (public/assets/character/<jins>/bmi_N.webp).
// Rasm almashganda (masalan vazn 68 -> 74 kg: bmi_22 -> bmi_24) yangisi yuklanib,
// eskisining ustidan 300 ms da silliq paydo bo'ladi — sakrash yoki bo'sh kadr yo'q.
// Rasm yuklanguncha yoki xato bo'lsa — oddiy SVG siluet.
import { useEffect, useState } from "react";

interface CharacterSpriteProps {
  src: string;
  /** <img> uchun klasslar (object-contain / object-cover, o'lcham, animatsiya) */
  imgClassName?: string;
  /** Siluet o'lchami uchun klasslar */
  fallbackClassName?: string;
  alt?: string;
}

const FADE_MS = 300;

export function CharacterSilhouette({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <circle cx="16" cy="11" r="5" className="fill-emerald-400" />
      <path d="M8 25 C8 19, 24 19, 24 25 Z" className="fill-emerald-500/80" />
    </svg>
  );
}

export function CharacterSprite({ src, imgClassName = "", fallbackClassName = "w-1/2 h-1/2", alt = "" }: CharacterSpriteProps) {
  // shown — to'liq ko'rinib turgan rasm; next — yuklanayotgan yangisi
  const [shown, setShown] = useState<string | null>(null);
  const [next, setNext] = useState<string>(src);
  const [nextReady, setNextReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (src === shown) { setNext(src); setNextReady(true); return; }
    setNext(src);
    setNextReady(false);
    setFailed(false);
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps

  // Yangi rasm yuklangach — 300 ms o'tish, keyin eskisi olib tashlanadi
  useEffect(() => {
    if (!nextReady || next === shown) return;
    const id = window.setTimeout(() => setShown(next), FADE_MS);
    return () => window.clearTimeout(id);
  }, [nextReady, next, shown]);

  const showFallback = failed || (!shown && !nextReady);

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {showFallback && <CharacterSilhouette className={fallbackClassName} />}
      {shown && shown !== next && (
        <img src={shown} alt="" aria-hidden="true" draggable={false} className={`absolute inset-0 w-full h-full select-none pointer-events-none ${imgClassName}`} />
      )}
      {!failed && (
        <img
          key={next}
          src={next}
          alt={alt}
          draggable={false}
          decoding="async"
          onLoad={() => setNextReady(true)}
          onError={() => { if (!shown) setFailed(true); else setNext(shown); }}
          className={`absolute inset-0 w-full h-full select-none pointer-events-none transition-opacity duration-300 ${nextReady ? "opacity-100" : "opacity-0"} ${imgClassName}`}
        />
      )}
    </div>
  );
}
