// @lat: [[lat.md/interface#Interface#App and the HUD]]
import React from 'react';
import { MapType } from '../types';

// Little painted postcards for the menu's battlefield picker.
const SCENES: Record<MapType, { sky: [string, string]; far: string; ground: string; art: React.ReactNode }> = {
  [MapType.COUNTRYSIDE]: { sky: ['#7db8e8', '#d6ecf7'], far: '#4d8a55', ground: '#3f7a35', art: <>
    <path d="M34 15 Q30 20 38 24 T36 34 L46 34 Q48 28 44 23 T39 15Z" fill="#4aa3dc" />
    <path d="M10 26 l4 -11 4 11Z M17 29 l3.5 -10 3.5 10Z M58 27 l4 -12 4 12Z" fill="#1f5128" />
  </> },
  [MapType.URBAN]: { sky: ['#6d7f92', '#c4ccd2'], far: '#68737e', ground: '#5c6168', art: <>
    <path d="M6 26V11h9v15Z M17 26V7h8v19Z M50 26V9h10v17Z M62 26V14h9v12Z" fill="#39424d" />
    <path d="M9 14h2v2H9Z M19 10h2v2h-2Z M22 15h2v2h-2Z M53 12h2v2h-2Z M57 17h2v2h-2Z M65 17h2v2h-2Z" fill="#ffd27a" />
    <path d="M30 34 L37 18 H40 L48 34Z" fill="#43484f" />
  </> },
  [MapType.DESERT]: { sky: ['#e9a552', '#fbe3ae'], far: '#d49a4c', ground: '#c9873b', art: <>
    <circle cx="60" cy="8" r="4" fill="#fff3cf" />
    <path d="M0 27 Q18 15 38 25 T80 21 V34 H0Z" fill="#dda55a" />
    <path d="M17 26v-8 M17 22h-3v-3 M17 21h3v-3" stroke="#4d7a3c" strokeWidth="2" fill="none" />
  </> },
  [MapType.ARCHIPELAGO]: { sky: ['#58b8e0', '#d9f4f7'], far: '#3a9fc4', ground: '#1f86b5', art: <>
    <path d="M4 26 Q14 17 28 25 L28 28 Q14 31 4 26Z M46 24 Q58 14 76 24 Q62 31 46 24Z" fill="#e6cf8f" />
    <path d="M8 25 Q15 19 24 25Z M51 23 Q59 17 70 23Z" fill="#4c9a4a" />
    <path d="M28 25 H46" stroke="#8a5a33" strokeWidth="2" />
  </> },
  [MapType.VOLCANO]: { sky: ['#4a3a4c', '#e59a63'], far: '#4a3c3b', ground: '#332c2a', art: <>
    <path d="M36 7 Q30 2 38 -2 Q48 -4 52 1 Q58 4 48 8Z" fill="#5b5054" />
    <path d="M14 24 L34 8 H46 L66 24Z" fill="#2a2221" />
    <path d="M36 8 H44 L42 13 L45 18 L39 24 Q50 28 44 34 H32 Q38 28 34 24 L40 17 L38 12Z" fill="#ff6a1c" />
    <path d="M39 9 L41 9 L40 13 L42.5 18 L37 24 Q46 28 40 34 H36 Q42 28 35.5 24 L41 17Z" fill="#ffd05a" />
  </> },
  [MapType.MOON]: { sky: ['#020208', '#0d1020'], far: '#6f7076', ground: '#8f9095', art: <>
    <path d="M6 5h1v1H6Z M22 3h1v1h-1Z M31 9h1v1h-1Z M46 4h1v1h-1Z M72 7h1v1h-1Z M66 12h1v1h-1Z M14 11h1v1h-1Z" fill="#fff" />
    <circle cx="49" cy="9" r="4.6" fill="#2f6fc4" /><path d="M45.4 8 q3 -3 4.6 0 t3.4 1 q-1 3.4 -4.2 3.6 t-3.8 -4.6Z" fill="#dfeaf5" />
    <path d="M37 19 L41 23 L36 27 L42 34 H48 L43 27 L47 23 L43 19Z" fill="#0a0b10" />
    <ellipse cx="17" cy="27" rx="8" ry="2.6" fill="#5d5e64" /><ellipse cx="17" cy="27.8" rx="6.4" ry="1.7" fill="#b9babf" /><ellipse cx="66" cy="30" rx="5" ry="1.6" fill="#5d5e64" />
  </> },
  [MapType.WINTER]: { sky: ['#9db9d4', '#eef5fb'], far: '#b9cbdc', ground: '#e8f0f7', art: <>
    <path d="M34 15 Q30 20 38 24 T36 34 L46 34 Q48 28 44 23 T39 15Z" fill="#b5d9ee" />
    <path d="M10 27 l4.5 -13 4.5 13Z M57 28 l4.5 -13 4.5 13Z" fill="#2f5d52" />
    <path d="M12.2 20.5 L14.5 14 L16.8 20.5Z M59.2 21.5 L61.5 15 L63.8 21.5Z" fill="#fff" />
  </> },
};

export const MapThumb: React.FC<{ map: MapType; className?: string }> = ({ map, className }) => {
  const s = SCENES[map];
  return (
    <svg viewBox="0 0 80 34" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs><linearGradient id={`sky-${map}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.sky[0]} /><stop offset="0.6" stopColor={s.sky[1]} /></linearGradient></defs>
      <rect width="80" height="34" fill={`url(#sky-${map})`} />
      <path d="M0 17 Q12 9 26 15 T54 13 T80 16 V34 H0Z" fill={s.far} />
      <rect y="19" width="80" height="15" fill={s.ground} />
      {s.art}
    </svg>
  );
};
