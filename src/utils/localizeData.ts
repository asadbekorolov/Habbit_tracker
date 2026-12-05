// Ma'lumot modullaridagi (badges.ts, levels.ts) matnlarni joriy tilga
// o'giradi. Modullarning o'zida o'zbekcha matn standart qiymat bo'lib qoladi
// (server shartlari va testlar shunga tayanadi); ekranga esa shu yerdan chiqadi.
type TFn = (key: any, fallback?: string) => string;

/** Daraja nomi (1–10; undan yuqorisi — 10-darajaning nomi). */
export function levelName(t: TFn, level: number, fallback?: string): string {
  const n = Math.min(Math.max(Math.floor(level) || 1, 1), 10);
  return t(`level_${n}`, fallback);
}

interface BadgeLike {
  id: string;
  tier: string;
  title: string;
  tierLabel: string;
  description: string;
  howToEarn: string;
}

/** Nishonning sarlavha/daraja/tavsif/shartini joriy tilda qaytaradi. */
export function localizeBadge<B extends BadgeLike>(t: TFn, b: B): B {
  return {
    ...b,
    title: t(`badge_${b.id}_title`, b.title),
    tierLabel: t(`badge_tier_${b.tier}`, b.tierLabel),
    description: t(`badge_${b.id}_desc`, b.description),
    howToEarn: t(`badge_${b.id}_how`, b.howToEarn),
  };
}
