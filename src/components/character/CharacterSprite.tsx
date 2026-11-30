// Jins + BMI bo'yicha tayyor personaj rasmi (utils/characterSprites — Vite hash'li URL).
// Rasm almashganda (masalan vazn 68 -> 74 kg: bmi_22 -> bmi_24) yangisi yuklanib,
// eskisining ustidan 300 ms da silliq paydo bo'ladi — sakrash yoki bo'sh kadr yo'q.
// Rasm yuklanguncha yoki xato bo'lsa — oddiy SVG siluet.
//
// Holat "qaysi src yuklandi" ko'rinishida saqlanadi (boolean emas): yuklanish
// hodisasi effektdan oldin kelsa ham yo'qolmaydi. Brauzer keshdan rasmni
// handler ulanmasdan oldin olib bo'lgan bo'lsa — layout effekt `complete` ni
// o'zi tekshiradi.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

interface CharacterSpriteProps {
  src: string;
  /** <img> uchun klasslar (object-contain / object-cover, o'lcham) */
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
  /** Oxirgi to'liq yuklangan rasm */
  const [displayed, setDisplayed] = useState<string | null>(null);
  /** O'tish paytida pastda qoladigan eski rasm */
  const [fadingFrom, setFadingFrom] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const ready = displayed === src;

  const displayedRef = useRef<string | null>(null);
  const markLoaded = useCallback((loaded: string) => {
    const prev = displayedRef.current;
    if (prev === loaded) return;
    displayedRef.current = loaded;
    setFadingFrom(prev);
    setDisplayed(loaded);
  }, []);

  // Rasm handler ulanmasdan oldin (keshdan) yuklanib bo'lgan bo'lsa
  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) markLoaded(src);
  }, [src, markLoaded]);

  useEffect(() => {
    if (!fadingFrom) return;
    const id = window.setTimeout(() => setFadingFrom(null), FADE_MS);
    return () => window.clearTimeout(id);
  }, [fadingFrom]);

  const under = ready ? fadingFrom : displayed;
  const showFallback = !ready && !under;

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {showFallback && <CharacterSilhouette className={fallbackClassName} />}
      {under && under !== src && (
        <img src={under} alt="" aria-hidden="true" draggable={false} className={`absolute inset-0 w-full h-full select-none pointer-events-none ${imgClassName}`} />
      )}
      {src && failed !== src && (
        <img
          ref={imgRef}
          key={src}
          src={src}
          alt={alt}
          draggable={false}
          onLoad={() => markLoaded(src)}
          onError={(e) => {
            console.warn("[CharacterSprite] rasm yuklanmadi:", src, e.nativeEvent);
            setFailed(src);
          }}
          className={`absolute inset-0 w-full h-full select-none pointer-events-none transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"} ${imgClassName}`}
        />
      )}
    </div>
  );
}
