// Kun tartibi bloklari ikonkalari — yagona ro'yxat (jadval, oyna, bosh sahifa).
import type React from "react";
import {
  Sunrise, Sun, Briefcase, Utensils, GraduationCap, BookOpen, Dumbbell, Coffee,
  Moon, Bed, Heart, Target, Zap, Clock, Activity, Shield,
} from "lucide-react";

export const ROUTINE_ICONS: Record<string, React.ElementType> = {
  Sunrise, Sun, Briefcase, Utensils, GraduationCap, BookOpen, Dumbbell, Coffee,
  Moon, Bed, Heart, Target, Zap, Clock,
  // Eski bloklar uchun (tanlovda ko'rsatilmaydi)
  Activity, Shield,
};

/** Oynadagi tanlov tartibi */
export const ROUTINE_ICON_CHOICES = [
  "Sunrise", "Sun", "Briefcase", "Utensils", "GraduationCap", "BookOpen", "Dumbbell",
  "Coffee", "Moon", "Bed", "Heart", "Target", "Zap", "Clock",
] as const;

export const routineIcon = (name: string | null | undefined): React.ElementType =>
  (name && ROUTINE_ICONS[name]) || Clock;
