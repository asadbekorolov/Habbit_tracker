// Personajning tashqi ko'rinishi: jins, BMI qomati, kiyimlar va kontekst holati.
// Sof hisoblar — utils/characterState.ts; kiyimlar — useWearables (React Query).
import { useEffect, useMemo, useState } from "react";
import type { Profile } from "../services/supabase";
import {
  bodyTierOf,
  computeBmi,
  contextStateOf,
  normalizeGender,
  tashkentHour,
  type BodyTier,
  type ContextState,
  type Gender,
} from "../utils/characterState";
import type { Loadout } from "../utils/wearables";
import { BMI_CATEGORY_KEY, bmiCategory, bmiStep } from "../utils/characterAssets";
import { characterSpriteUrl } from "../utils/characterSprites";
import type { TKey } from "../utils/i18n";
import { useWearables } from "./useWearables";

export type { BodyTier, ContextState, Gender };

export interface UseCharacterAvatarOptions {
  profile?: Profile | null;
  /** Navbatdagi (hali bajarilmagan) odat nomi — sport bo'lsa krossovka bog'lanadi */
  activeHabitName?: string | null;
}

export interface UseCharacterAvatarResult {
  gender: Gender;
  bmi: number;
  bmiFormatted: string;
  /** Rasm bosqichi 18..35 (BMI butun qismi) */
  bmiStep: number;
  /** Vite hash'li URL (src/assets/character/<jins>/bmi_<bosqich>.webp) */
  spriteSrc: string;
  /** "Normal vazn" va h.k. */
  bmiCategoryKey: TKey;
  bodyTier: BodyTier;
  contextState: ContextState;
  heightCm: number;
  weightKg: number;
  loadout: Loadout;
}

/** Soat almashganda kontekst (tong / kech) o'zi yangilanadi */
function useTashkentHour(): number {
  const [hour, setHour] = useState(() => tashkentHour());
  useEffect(() => {
    const id = window.setInterval(() => setHour(tashkentHour()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return hour;
}

export function useCharacterAvatar({ profile, activeHabitName }: UseCharacterAvatarOptions = {}): UseCharacterAvatarResult {
  const hour = useTashkentHour();
  const { loadout } = useWearables(profile?.id);
  const base = useMemo(() => {
    const { bmi, raw, heightCm, weightKg } = computeBmi(profile?.height_cm, profile?.weight_kg);
    const gender = normalizeGender(profile?.gender);
    return {
      gender,
      bmi,
      bmiFormatted: bmi.toFixed(1),
      bmiStep: bmiStep(raw),
      spriteSrc: characterSpriteUrl(gender, raw),
      bmiCategoryKey: BMI_CATEGORY_KEY[bmiCategory(bmi)],
      bodyTier: bodyTierOf(bmi),
      heightCm,
      weightKg,
    };
  }, [profile?.height_cm, profile?.weight_kg, profile?.gender]);
  const contextState = contextStateOf(hour, activeHabitName);
  return { ...base, contextState, loadout };
}
