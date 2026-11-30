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
    const { bmi, heightCm, weightKg } = computeBmi(profile?.height_cm, profile?.weight_kg);
    return {
      gender: normalizeGender(profile?.gender),
      bmi,
      bmiFormatted: bmi.toFixed(1),
      bodyTier: bodyTierOf(bmi),
      heightCm,
      weightKg,
    };
  }, [profile?.height_cm, profile?.weight_kg, profile?.gender]);
  const contextState = contextStateOf(hour, activeHabitName);
  return { ...base, contextState, loadout };
}
