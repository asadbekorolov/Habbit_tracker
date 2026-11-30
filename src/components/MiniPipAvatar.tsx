import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { Profile } from '../services/supabase';
import { useCharacterAvatar } from '../hooks/useCharacterAvatar';
import { useCelebration } from '../utils/characterEvents';
import { IdrokCharacter2D } from './character/IdrokCharacter2D';

export interface MiniPipAvatarProps {
  profile?: Profile;
  activeHabitName?: string;
  className?: string;
  /** Eski chaqiruvlar uchun qoldirilgan (ishlatilmaydi) */
  onProfileUpdate?: (p: Profile) => void;
  onClick?: () => void;
}

/** Kichik personaj — bosh va yelka; kiyim va emotsiya Bosh sahifadagi bilan bir xil */
export const MiniPipAvatar: React.FC<MiniPipAvatarProps> = ({ profile, activeHabitName, className = '', onClick }) => {
  const look = useCharacterAvatar({ profile, activeHabitName });
  const celebration = useCelebration();
  const navigate = useNavigate();

  const handleClick = () => {
    // Antropometriya faqat Profildagi "Shaxsiy parametrlar"da tahrirlanadi
    if (onClick) onClick();
    else navigate('/profile');
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`BMI: ${look.bmiFormatted}`}
      title={`BMI: ${look.bmiFormatted}`}
      className={`w-11 h-11 rounded-2xl border border-emerald-500/30 overflow-hidden flex items-center justify-center cursor-pointer active:scale-95 transition-all shadow-md shrink-0 relative ${className}`}
      style={{ background: 'radial-gradient(circle at 50% 60%, rgba(16,185,129,0.22), #090d16 70%)' }}
    >
      <IdrokCharacter2D
        gender={look.gender}
        bodyTier={look.bodyTier}
        loadout={look.loadout}
        pose={celebration.active ? 'celebrate' : look.contextState}
        variant="avatar"
        aura={false}
        className="w-full h-full"
      />
    </button>
  );
};
