import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { Profile } from '../services/supabase';
import { useCharacterAvatar } from '../hooks/useCharacterAvatar';
import { CharacterSprite } from './character/CharacterSprite';

export interface MiniPipAvatarProps {
  profile?: Profile;
  activeHabitName?: string;
  className?: string;
  /** Eski chaqiruvlar uchun qoldirilgan (ishlatilmaydi) */
  onProfileUpdate?: (p: Profile) => void;
  onClick?: () => void;
}

/** Kichik personaj nishoni: jins va BMI rasmining yuqori qismi (yuz va yelka) */
export const MiniPipAvatar: React.FC<MiniPipAvatarProps> = ({ profile, activeHabitName, className = '', onClick }) => {
  const look = useCharacterAvatar({ profile, activeHabitName });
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
      style={{ background: 'radial-gradient(circle at 50% 70%, rgb(var(--brand-rgb)/0.25), var(--app-bg) 72%)' }}
    >
      <CharacterSprite
        src={look.spriteSrc}
        imgClassName="object-cover object-top scale-150 origin-top"
        fallbackClassName="w-8 h-8"
      />
    </button>
  );
};
