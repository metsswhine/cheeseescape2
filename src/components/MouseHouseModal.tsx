import { useState } from 'react';
import { Star, X, Check, ArrowUpCircle } from 'lucide-react';
import {
  HOUSE_MAX_LEVEL,
  HOUSE_MAX_LEVEL_SUM,
  HOUSE_UPGRADES,
  getHouseLevelSum,
  type HouseSlotDef,
} from '../game/houseData';
import {
  MAX_TOTAL_STARS,
  countTotalEarnedStars,
  getAvailableStars,
  upgradeHouseSlot,
  type HouseSlot,
  type ProgressData,
} from '../game/progress';

interface MouseHouseModalProps {
  open: boolean;
  onClose: () => void;
  progress: ProgressData;
  onProgressChange: (next: ProgressData) => void;
}

/**
 * Interactive layered SVG cutaway diorama of the hero mouse's room.
 * Every slot (wall, floor, rug, pantry, bed, lighting) visually upgrades in real time.
 */
function MouseHouseDiorama({ levels }: { levels: Record<HouseSlot, number> }) {
  const wallLv = levels.wall ?? 0;
  const floorLv = levels.floor ?? 0;
  const rugLv = levels.rug ?? 0;
  const pantryLv = levels.pantry ?? 0;
  const bedLv = levels.bed ?? 0;
  const lightLv = levels.lighting ?? 0;

  // Ambient warmth brightens as lighting is upgraded
  const glowOpacity = [0.22, 0.36, 0.48, 0.62][lightLv] ?? 0.22;

  return (
    <svg
      viewBox="0 0 800 440"
      className="h-full w-full select-none"
      role="img"
      aria-label="ネズミの家の部屋プレビュー"
    >
      <defs>
        {/* Outer wood frame / baseboard gradient */}
        <linearGradient id="mh-outer-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3c2617" />
          <stop offset="100%" stopColor="#20130b" />
        </linearGradient>

        {/* Warm interior light glow */}
        <radialGradient id="mh-room-glow" cx="50%" cy={lightLv >= 2 ? '24%' : '56%'} r="62%">
          <stop offset="0%" stopColor="#ffe599" stopOpacity={glowOpacity} />
          <stop offset="55%" stopColor="#f5b301" stopOpacity={glowOpacity * 0.28} />
          <stop offset="100%" stopColor="#1b1109" stopOpacity="0" />
        </radialGradient>

        {/* Soft floor shadow under furniture */}
        <radialGradient id="mh-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#160c05" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#160c05" stopOpacity="0" />
        </radialGradient>

        {/* Wall patterns */}
        <pattern id="mh-stripe-wall" width="36" height="40" patternUnits="userSpaceOnUse">
          <rect width="36" height="40" fill="#e5d0ab" />
          <rect x="0" y="0" width="16" height="40" fill="#d8be90" />
        </pattern>
        <pattern id="mh-royal-wall" width="60" height="60" patternUnits="userSpaceOnUse">
          <rect width="60" height="60" fill="#7d2224" />
          <circle cx="30" cy="30" r="9" fill="#c98c24" fillOpacity="0.28" />
          <circle cx="27" cy="28" r="2.2" fill="#7d2224" fillOpacity="0.55" />
          <circle cx="33" cy="32" r="1.8" fill="#7d2224" fillOpacity="0.55" />
          <path d="M0 30 L8 22 L16 30 L8 38 Z" fill="#f5b301" fillOpacity="0.16" />
        </pattern>

        {/* Floor patterns */}
        <pattern id="mh-cork-floor" width="28" height="28" patternUnits="userSpaceOnUse">
          <rect width="28" height="28" fill="#bc8953" />
          <circle cx="6" cy="8" r="1.5" fill="#9a6a38" />
          <circle cx="20" cy="5" r="1.1" fill="#cfa06d" />
          <circle cx="14" cy="20" r="1.6" fill="#9a6a38" />
          <circle cx="23" cy="23" r="1" fill="#d8ab79" />
        </pattern>
        <pattern id="mh-marble-floor" width="64" height="36" patternUnits="userSpaceOnUse">
          <rect width="64" height="36" fill="#ede4d3" />
          <rect width="32" height="18" fill="#463a31" />
          <rect x="32" y="18" width="32" height="18" fill="#463a31" />
          <path d="M0 0 L64 0 M0 18 L64 18" stroke="#c99c28" strokeOpacity="0.35" strokeWidth="1" />
        </pattern>

        {/* Arch clipping path for the cozy baseboard mouse-hole cutout */}
        <clipPath id="mh-arch-clip">
          <path d="M56 410 L56 175 Q56 26 400 26 Q744 26 744 175 L744 410 Z" />
        </clipPath>
      </defs>

      {/* Outer cozy baseboard background */}
      <rect width="800" height="440" fill="url(#mh-outer-wood)" />
      {/* Baseboard subtle wood grain lines */}
      <g opacity="0.18" stroke="#9e6d43" strokeWidth="1.5">
        <line x1="0" y1="68" x2="800" y2="68" />
        <line x1="0" y1="158" x2="800" y2="158" />
        <line x1="0" y1="264" x2="800" y2="264" />
        <line x1="0" y1="354" x2="800" y2="354" />
      </g>

      {/* Room Interior inside the arch */}
      <g clipPath="url(#mh-arch-clip)">
        {/* === WALL LAYER === */}
        {wallLv === 0 && (
          <g>
            <rect x="40" y="20" width="720" height="270" fill="#5e4b3c" />
            <rect x="40" y="252" width="720" height="38" fill="#4a392c" />
            {/* Plaster cracks & patch */}
            <path
              d="M190 95 L206 122 L196 144 L214 170"
              fill="none"
              stroke="#3a2c22"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M590 120 L578 148 L595 162"
              fill="none"
              stroke="#3a2c22"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <ellipse cx="280" cy="186" rx="22" ry="12" fill="#4b3a2e" opacity="0.55" />
          </g>
        )}
        {wallLv === 1 && (
          <g>
            <rect x="40" y="20" width="720" height="270" fill="url(#mh-stripe-wall)" />
            <rect x="40" y="252" width="720" height="38" fill="#b48a5b" />
            <rect x="40" y="250" width="720" height="5" fill="#7c5632" />
          </g>
        )}
        {wallLv === 2 && (
          <g>
            <rect x="40" y="20" width="720" height="270" fill="#6f8776" />
            {/* Wainscoting wood paneling */}
            <rect x="40" y="198" width="720" height="92" fill="#8b623c" />
            <rect x="40" y="194" width="720" height="8" fill="#b88d5d" />
            {[95, 165, 235, 305, 375, 445, 515, 585, 655].map((x) => (
              <rect
                key={x}
                x={x}
                y="210"
                width="54"
                height="62"
                rx="3"
                fill="#7a5230"
                stroke="#a87c4f"
                strokeWidth="1.5"
              />
            ))}
          </g>
        )}
        {wallLv === 3 && (
          <g>
            <rect x="40" y="20" width="720" height="270" fill="url(#mh-royal-wall)" />
            <rect x="40" y="202" width="720" height="88" fill="#4a1d19" />
            <rect x="40" y="198" width="720" height="7" fill="#d9a834" />
            <rect x="40" y="274" width="720" height="5" fill="#d9a834" opacity="0.7" />
            {/* Framed cheese portrait */}
            <rect x="348" y="102" width="104" height="74" rx="6" fill="#d9a834" />
            <rect x="356" y="110" width="88" height="58" rx="3" fill="#2a1612" />
            <polygon points="374,154 402,124 428,154" fill="#ffd23f" />
            <circle cx="400" cy="145" r="4.5" fill="#d48c06" />
            <circle cx="412" cy="148" r="3" fill="#d48c06" />
          </g>
        )}

        {/* Small round attic window on upper back-left wall */}
        <g transform="translate(268, 128)">
          <circle r="34" fill="#3a2618" />
          <circle r="28" fill={wallLv >= 2 ? '#293e66' : '#1f2c47'} />
          {/* Moon & stars outside */}
          <circle cx="-10" cy="-9" r="7" fill="#ffe9a3" />
          <circle cx="-7" cy="-11" r="6" fill={wallLv >= 2 ? '#293e66' : '#1f2c47'} />
          <circle cx="11" cy="-6" r="1.8" fill="#fff8d6" />
          <circle cx="4" cy="8" r="1.4" fill="#fff8d6" />
          <circle cx="15" cy="9" r="1.2" fill="#fff8d6" />
          {/* Window mullions */}
          <line x1="-28" y1="0" x2="28" y2="0" stroke="#4f331e" strokeWidth="3.5" />
          <line x1="0" y1="-28" x2="0" y2="28" stroke="#4f331e" strokeWidth="3.5" />
        </g>

        {/* Left & Right subtle wall corner depth shadows */}
        <polygon points="50,20 148,110 148,284 50,410" fill="#180e08" opacity="0.22" />
        <polygon points="750,20 652,110 652,284 750,410" fill="#180e08" opacity="0.22" />

        {/* === FLOOR LAYER === */}
        {floorLv === 0 && (
          <g>
            <polygon points="40,284 760,284 760,420 40,420" fill="#6b4b32" />
            {[304, 328, 354, 382, 412].map((y) => (
              <line key={y} x1="40" y1={y} x2="760" y2={y} stroke="#442d1c" strokeWidth="2.5" />
            ))}
            {[170, 340, 520, 660].map((x) => (
              <line key={x} x1={x} y1="284" x2={x + (x - 400) * 0.25} y2="420" stroke="#442d1c" strokeWidth="2" />
            ))}
          </g>
        )}
        {floorLv === 1 && (
          <g>
            <polygon points="40,284 760,284 760,420 40,420" fill="url(#mh-cork-floor)" />
            <line x1="40" y1="284" x2="760" y2="284" stroke="#7d5227" strokeWidth="4" />
          </g>
        )}
        {floorLv === 2 && (
          <g>
            <polygon points="40,284 760,284 760,420 40,420" fill="#c99352" />
            {[298, 316, 336, 358, 382, 408].map((y, idx) => (
              <line
                key={y}
                x1="40"
                y1={y}
                x2="760"
                y2={y}
                stroke={idx % 2 === 0 ? '#9c682e' : '#b27b3c'}
                strokeWidth="2"
              />
            ))}
            {[120, 220, 320, 420, 520, 620, 720].map((x) => (
              <line
                key={x}
                x1={x}
                y1="284"
                x2={x + (x - 400) * 0.28}
                y2="420"
                stroke="#8e5e28"
                strokeWidth="1.5"
                opacity="0.55"
              />
            ))}
            {/* Soft specular highlight band */}
            <polygon points="220,284 580,284 640,420 160,420" fill="#fff2cc" opacity="0.16" />
          </g>
        )}
        {floorLv === 3 && (
          <g>
            <polygon points="40,284 760,284 760,420 40,420" fill="url(#mh-marble-floor)" />
            <rect x="40" y="284" width="720" height="8" fill="#d9a834" />
            <polygon points="210,284 590,284 680,420 120,420" fill="#ffffff" opacity="0.16" />
          </g>
        )}

        {/* === RUG LAYER === */}
        {rugLv === 1 && (
          <g transform="translate(400, 350)">
            <ellipse rx="116" ry="38" fill="#c97349" stroke="#7d4329" strokeWidth="3" />
            <ellipse rx="88" ry="28" fill="#e5b869" stroke="#a66c32" strokeWidth="2" strokeDasharray="8 6" />
            <ellipse rx="52" ry="17" fill="#5e8a7d" />
          </g>
        )}
        {rugLv === 2 && (
          <g transform="translate(400, 350)">
            <polygon points="-138,-36 138,-36 168,38 -168,38" fill="#527b72" stroke="#f0e4cc" strokeWidth="4" />
            <polygon points="-118,-26 118,-26 142,28 -142,28" fill="none" stroke="#e8c87e" strokeWidth="2.5" strokeDasharray="10 6" />
            <line x1="-150" y1="0" x2="150" y2="0" stroke="#e8c87e" strokeWidth="4" opacity="0.55" />
          </g>
        )}
        {rugLv === 3 && (
          <g transform="translate(400, 352)">
            <polygon points="-164,-42 164,-42 204,44 -204,44" fill="#9a1e2a" stroke="#f5b301" strokeWidth="5" />
            <polygon points="-142,-30 142,-30 176,32 -176,32" fill="none" stroke="#ffd86e" strokeWidth="2.5" />
            <ellipse rx="62" ry="18" fill="#7a141f" stroke="#ffd86e" strokeWidth="2" />
          </g>
        )}

        {/* === PANTRY / CHEESE SHELF (LEFT SIDE) === */}
        <g transform="translate(186, 286)">
          <ellipse cx="0" cy="14" rx="64" ry="14" fill="url(#mh-shadow)" />
          {pantryLv === 0 && (
            <g>
              {/* Tin can & acorn */}
              <rect x="-42" y="-22" width="32" height="32" rx="4" fill="#8b9099" stroke="#52565c" strokeWidth="2" />
              <ellipse cx="-26" cy="-22" rx="16" ry="5" fill="#afb4bc" />
              <circle cx="14" cy="-2" r="12" fill="#8f5c2d" />
              <path d="M2 -6 Q14 -18 26 -6 Z" fill="#593718" />
            </g>
          )}
          {pantryLv === 1 && (
            <g>
              {/* Wooden mini cheese rack */}
              <rect x="-48" y="-82" width="96" height="90" rx="4" fill="#9e6c3f" stroke="#5a391e" strokeWidth="3" />
              <rect x="-40" y="-44" width="80" height="6" fill="#6b4526" />
              <rect x="-40" y="-8" width="80" height="6" fill="#6b4526" />
              {/* Mini cheese wedges */}
              <polygon points="-32,-44 -4,-66 20,-44" fill="#ffd23f" />
              <circle cx="-6" cy="-50" r="2.8" fill="#d48c06" />
              <rect x="22" y="-62" width="14" height="18" rx="3" fill="#e8d09f" />
              <polygon points="-28,-8 -10,-28 16,-8" fill="#f5b301" />
            </g>
          )}
          {pantryLv === 2 && (
            <g>
              {/* Table & Tea Set + Cheese Platter */}
              <rect x="-56" y="-84" width="112" height="92" rx="6" fill="#82522d" stroke="#4f2f17" strokeWidth="3" />
              <rect x="-48" y="-76" width="96" height="34" rx="2" fill="#5a381f" />
              <rect x="-48" y="-34" width="96" height="32" rx="2" fill="#5a381f" />
              {/* Porcelain teapot */}
              <ellipse cx="-16" cy="-50" rx="14" ry="11" fill="#f6efe2" />
              <circle cx="-16" cy="-62" r="4" fill="#e0b248" />
              <path d="M-2 -52 Q6 -54 4 -46" fill="none" stroke="#f6efe2" strokeWidth="3" />
              {/* Cheese platter */}
              <ellipse cx="22" cy="-46" rx="18" ry="5" fill="#d8cbb8" />
              <polygon points="8,-48 24,-66 36,-48" fill="#ffd23f" />
              {/* Bottles on lower shelf */}
              <rect x="-32" y="-26" width="12" height="22" rx="3" fill="#639a79" />
              <rect x="-12" y="-22" width="12" height="18" rx="3" fill="#cf764e" />
              <polygon points="10,-2 26,-20 40,-2" fill="#ffd23f" />
            </g>
          )}
          {pantryLv === 3 && (
            <g>
              {/* Royal golden cheese glass showcase */}
              <rect x="-60" y="-44" width="120" height="56" rx="5" fill="#6e241b" stroke="#e5b842" strokeWidth="3" />
              <rect x="-48" y="-32" width="42" height="32" rx="2" fill="#521912" stroke="#e5b842" strokeWidth="1.5" />
              <rect x="6" y="-32" width="42" height="32" rx="2" fill="#521912" stroke="#e5b842" strokeWidth="1.5" />
              {/* Velvet cushion + golden cheese under glass dome */}
              <rect x="-38" y="-50" width="76" height="8" rx="4" fill="#a8212b" />
              <polygon points="-24,-50 4,-84 28,-50" fill="#ffe04a" stroke="#f5a600" strokeWidth="2" />
              <circle cx="0" cy="-62" r="4" fill="#c97d00" />
              <circle cx="12" cy="-58" r="3" fill="#c97d00" />
              {/* Glass dome */}
              <path
                d="M-36,-48 A36,48 0 0 1 36,-48 Z"
                fill="#ffffff"
                fillOpacity="0.22"
                stroke="#fff6d1"
                strokeWidth="2"
              />
              <circle cx="0" cy="-98" r="5" fill="#ffd54a" />
            </g>
          )}
        </g>

        {/* === BED (RIGHT SIDE) === */}
        <g transform="translate(602, 294)">
          <ellipse cx="0" cy="22" rx="76" ry="18" fill="url(#mh-shadow)" />
          {bedLv === 0 && (
            <g>
              {/* Straw & cloth scrap nest */}
              <ellipse cx="0" cy="6" rx="64" ry="20" fill="#b59452" />
              <ellipse cx="-6" cy="4" rx="46" ry="13" fill="#d1b26d" />
              <path d="M-28 0 Q-12 -16 14 -6 L24 12 Q-6 18 -28 0 Z" fill="#9a5c4d" opacity="0.88" />
            </g>
          )}
          {bedLv === 1 && (
            <g>
              {/* Matchbox wooden bed */}
              <rect x="-64" y="-12" width="128" height="34" rx="6" fill="#c4784d" stroke="#5e341c" strokeWidth="3" />
              <rect x="-56" y="-20" width="112" height="24" rx="4" fill="#f2e6cf" />
              <ellipse cx="-32" cy="-16" rx="18" ry="10" fill="#fff8ee" />
              <rect x="-12" y="-18" width="66" height="28" rx="4" fill="#5e87a8" />
            </g>
          )}
          {bedLv === 2 && (
            <g>
              {/* Cozy quilted button bed */}
              <rect x="-68" y="-50" width="18" height="72" rx="6" fill="#6b4226" />
              <rect x="52" y="-28" width="16" height="50" rx="5" fill="#6b4226" />
              <rect x="-54" y="-14" width="108" height="34" rx="5" fill="#82502f" />
              <rect x="-54" y="-24" width="108" height="26" rx="6" fill="#f5ede0" />
              {/* Bolster pillow */}
              <ellipse cx="-34" cy="-22" rx="17" ry="11" fill="#ffd98a" stroke="#d49e46" strokeWidth="2" />
              {/* Quilted blue duvet */}
              <rect x="-16" y="-22" width="70" height="34" rx="8" fill="#46729c" />
              <line x1="8" y1="-22" x2="8" y2="12" stroke="#7aa4c9" strokeWidth="2" />
              <line x1="30" y1="-22" x2="30" y2="12" stroke="#7aa4c9" strokeWidth="2" />
            </g>
          )}
          {bedLv === 3 && (
            <g>
              {/* Royal canopy cheese king bed */}
              <rect x="-72" y="-134" width="10" height="156" fill="#d9a834" />
              <rect x="62" y="-134" width="10" height="156" fill="#d9a834" />
              {/* Velvet canopy top */}
              <path d="M-82,-130 L82,-130 L74,-104 Q0,-86 -74,-104 Z" fill="#9a1e2a" stroke="#ffd54a" strokeWidth="3" />
              {/* Draped side curtains */}
              <path d="M-72,-112 Q-46,-60 -66,6 L-72,6 Z" fill="#b32432" />
              <path d="M72,-112 Q46,-60 66,6 L72,6 Z" fill="#b32432" />
              {/* Mattress & royal duvet */}
              <rect x="-64" y="-18" width="128" height="36" rx="6" fill="#d9a834" />
              <rect x="-58" y="-28" width="116" height="24" rx="6" fill="#fff7e6" />
              <ellipse cx="-32" cy="-26" rx="20" ry="12" fill="#ffe285" stroke="#d9a834" strokeWidth="2" />
              <rect x="-12" y="-24" width="68" height="32" rx="7" fill="#b32432" stroke="#ffd54a" strokeWidth="2" />
            </g>
          )}
        </g>

        {/* === HERO GRAY MOUSE (CENTER) === */}
        <g transform="translate(400, 326)">
          <ellipse cx="0" cy="24" rx="34" ry="10" fill="url(#mh-shadow)" />
          {/* Tail */}
          <path d="M22 14 Q52 24 62 4" fill="none" stroke="#f0a8b0" strokeWidth="5.5" strokeLinecap="round" />
          {/* Body */}
          <ellipse cx="0" cy="4" rx="26" ry="22" fill="#9198a3" />
          <ellipse cx="0" cy="9" rx="16" ry="14" fill="#d3d8de" />
          {/* Little feet */}
          <ellipse cx="-12" cy="23" rx="8" ry="4.5" fill="#f0a8b0" />
          <ellipse cx="12" cy="23" rx="8" ry="4.5" fill="#f0a8b0" />
          {/* Head */}
          <circle cx="0" cy="-20" r="20" fill="#9aa1ac" />
          {/* Ears */}
          <circle cx="-17" cy="-35" r="11" fill="#8e959f" />
          <circle cx="-17" cy="-35" r="6.5" fill="#f4b1b8" />
          <circle cx="17" cy="-35" r="11" fill="#8e959f" />
          <circle cx="17" cy="-35" r="6.5" fill="#f4b1b8" />
          {/* Happy eyes */}
          <circle cx="-7" cy="-22" r="2.8" fill="#1e1815" />
          <circle cx="7" cy="-22" r="2.8" fill="#1e1815" />
          <circle cx="-8" cy="-23" r="1" fill="#fff" />
          <circle cx="6" cy="-23" r="1" fill="#fff" />
          {/* Nose & rosy cheeks */}
          <ellipse cx="0" cy="-16" rx="3.2" ry="2.2" fill="#eb8d98" />
          <ellipse cx="-12" cy="-15" rx="4" ry="2.2" fill="#f4b1b8" opacity="0.65" />
          <ellipse cx="12" cy="-15" rx="4" ry="2.2" fill="#f4b1b8" opacity="0.65" />
          {/* Holding a happy cheese slice! */}
          <polygon points="-10,12 4,-4 16,12" fill="#ffd23f" stroke="#d48c06" strokeWidth="1.2" />
          <circle cx="3" cy="6" r="2" fill="#d48c06" />
        </g>

        {/* === LIGHTING LAYER === */}
        {lightLv === 0 && (
          <g transform="translate(322, 294)">
            {/* Bottlecap candle */}
            <rect x="-12" y="0" width="24" height="6" rx="2" fill="#b34e3e" />
            <rect x="-5" y="-18" width="10" height="18" rx="2" fill="#fff3d6" />
            <path d="M0 -34 Q6 -24 0 -18 Q-6 -24 0 -34 Z" fill="#ffb833" />
            <circle cx="0" cy="-25" r="3" fill="#fff9db" />
          </g>
        )}
        {lightLv === 1 && (
          <g transform="translate(316, 294)">
            {/* Bottlecap crown desk lamp */}
            <ellipse cx="0" cy="4" rx="14" ry="4" fill="#c99c28" />
            <rect x="-3" y="-44" width="6" height="48" fill="#c99c28" />
            <polygon points="-24,-40 24,-40 16,-66 -16,-66" fill="#f3d078" stroke="#c99c28" strokeWidth="2.5" />
            <polygon points="-24,-40 24,-40 50,16 -50,16" fill="#ffe48c" opacity="0.16" />
          </g>
        )}
        {lightLv === 2 && (
          <g>
            {/* Warm fairy lights draped across arch ceiling */}
            <path
              d="M90,145 Q245,105 400,132 Q555,105 710,145"
              fill="none"
              stroke="#3b2616"
              strokeWidth="2.5"
            />
            {[
              [140, 134],
              [210, 121],
              [280, 118],
              [345, 125],
              [400, 132],
              [455, 125],
              [520, 118],
              [590, 121],
              [660, 134],
            ].map(([bx, by], i) => (
              <g key={i}>
                <circle cx={bx} cy={by + 4} r="13" fill="#ffdf73" opacity="0.22" />
                <circle cx={bx} cy={by + 4} r="5.5" fill="#fff0ad" />
              </g>
            ))}
          </g>
        )}
        {lightLv === 3 && (
          <g transform="translate(400, 30)">
            {/* Sparkling crystal mini chandelier */}
            <line x1="0" y1="0" x2="0" y2="54" stroke="#d9a834" strokeWidth="4" />
            <path d="M-56,74 Q0,98 56,74" fill="none" stroke="#ffd54a" strokeWidth="4" />
            <path d="M-32,70 Q0,84 32,70" fill="none" stroke="#ffd54a" strokeWidth="3" />
            {[-52, -28, 0, 28, 52].map((cx) => (
              <g key={cx}>
                <rect x={cx - 3} y="56" width="6" height="16" fill="#fff6db" />
                <path d={`M${cx} 42 Q${cx + 5} 50 ${cx} 56 Q${cx - 5} 50 ${cx} 42 Z`} fill="#ffdf5e" />
                <circle cx={cx} cy="50" r="14" fill="#ffe68c" opacity="0.22" />
              </g>
            ))}
            <polygon points="-8,82 0,100 8,82" fill="#e8f7ff" opacity="0.9" />
            <polygon points="-32,76 -26,90 -20,76" fill="#e8f7ff" opacity="0.85" />
            <polygon points="20,76 26,90 32,76" fill="#e8f7ff" opacity="0.85" />
          </g>
        )}

        {/* Warm room atmospheric lighting overlay */}
        <rect x="40" y="20" width="720" height="400" fill="url(#mh-room-glow)" pointerEvents="none" />
      </g>

      {/* Cozy thick wood arch frame bordering the mouse hole */}
      <path
        d="M56 410 L56 175 Q56 26 400 26 Q744 26 744 175 L744 410"
        fill="none"
        stroke="#633f24"
        strokeWidth="14"
      />
      <path
        d="M56 410 L56 175 Q56 26 400 26 Q744 26 744 175 L744 410"
        fill="none"
        stroke="#a87648"
        strokeWidth="3"
        opacity="0.55"
      />
      {/* Lower wooden floor sill */}
      <rect x="34" y="406" width="732" height="18" rx="4" fill="#52321b" />
    </svg>
  );
}

export function MouseHouseModal({
  open,
  onClose,
  progress,
  onProgressChange,
}: MouseHouseModalProps) {
  const [selectedSlot, setSelectedSlot] = useState<HouseSlot>('floor');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const totalEarned = countTotalEarnedStars(progress);
  const available = getAvailableStars(progress);
  const levelSum = getHouseLevelSum(progress.houseLevels);

  const slotDef: HouseSlotDef =
    HOUSE_UPGRADES.find((u) => u.slot === selectedSlot) ?? HOUSE_UPGRADES[0];
  const currentLevel = progress.houseLevels[selectedSlot] ?? 0;
  const currentTier = slotDef.tiers[currentLevel];
  const nextTier = currentLevel < HOUSE_MAX_LEVEL ? slotDef.tiers[currentLevel + 1] : null;
  const canAfford = nextTier ? available >= nextTier.cost : false;

  const handleUpgrade = () => {
    if (!nextTier) return;
    const next = upgradeHouseSlot(progress, selectedSlot, nextTier.cost);
    if (!next) return;
    onProgressChange(next);
    setFeedback(`「${nextTier.nameJa}」にアップデートしました`);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="ネズミの家"
    >
      <div className="flex w-full max-w-4xl max-h-[92vh] flex-col rounded-3xl bg-[#1d1510] border border-[#f5b301]/35 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#ffd54a] whitespace-nowrap">
              ネズミの家
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#e8d4be]">
              <span className="inline-flex items-center gap-1 font-bold text-[#ffd54a] font-num">
                <Star className="w-3.5 h-3.5 fill-[#ffd54a] text-[#ffd54a]" />
                所持 {available}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="font-num text-[#cbb69b]">
                累計 {totalEarned} / {MAX_TOTAL_STARS}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="font-num text-[#cbb69b]">
                改装 {levelSum} / {HOUSE_MAX_LEVEL_SUM}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="game-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#fff8ee] hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body: Room Diorama + Upgrade Controls */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Interactive Room Diorama */}
          <div className="relative mx-auto w-full max-w-2xl aspect-[800/440] overflow-hidden rounded-2xl border border-[#c99c28]/25 bg-[#20130b] shadow-inner">
            <MouseHouseDiorama levels={progress.houseLevels} />
          </div>

          {/* Upgrade Slot Tabs */}
          <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {HOUSE_UPGRADES.map((item) => {
              const lv = progress.houseLevels[item.slot] ?? 0;
              const active = item.slot === selectedSlot;
              const maxed = lv >= HOUSE_MAX_LEVEL;
              return (
                <button
                  key={item.slot}
                  type="button"
                  onClick={() => {
                    setSelectedSlot(item.slot);
                    setFeedback(null);
                  }}
                  className={`game-btn flex flex-col items-center justify-center rounded-xl px-2 py-2.5 border transition-colors ${
                    active
                      ? 'bg-[#362414] border-[#ffd54a] text-[#ffd54a]'
                      : 'bg-[#261c15] border-white/10 text-[#f5e7d2] hover:bg-[#302218]'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold whitespace-nowrap">{item.shortJa}</span>
                  <span
                    className={`mt-0.5 font-num text-[11px] whitespace-nowrap ${
                      maxed ? 'text-[#8ce6ba]' : 'text-[#cbb69b]'
                    }`}
                  >
                    {maxed ? 'MAX' : `Lv.${lv}/${HOUSE_MAX_LEVEL}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Focused Upgrade Detail Panel */}
          <div className="mt-4 rounded-2xl bg-[#261c15] border border-white/10 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xs font-bold text-[#ffd54a]">{slotDef.labelJa}</span>
                  <span className="font-num text-xs text-[#cbb69b]">
                    現在 Lv.{currentLevel} / {HOUSE_MAX_LEVEL}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2.5">
                  <span
                    className="inline-block h-4 w-4 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: (nextTier ?? currentTier).swatchHex }}
                  />
                  <h3 className="text-base sm:text-lg font-bold text-[#fff8ee] truncate">
                    {nextTier ? `次：${nextTier.nameJa}` : currentTier.nameJa}
                  </h3>
                </div>
                <p className="mt-1 text-xs sm:text-sm text-[#d6c3aa]">
                  {nextTier ? nextTier.descJa : 'このパーツは最高レベルまで強化済みです。'}
                </p>
                {feedback && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#8ce6ba]">
                    <Check className="w-3.5 h-3.5" />
                    {feedback}
                  </p>
                )}
              </div>

              <div className="shrink-0 sm:min-w-[200px]">
                {nextTier ? (
                  <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={handleUpgrade}
                      className={`game-btn flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-black whitespace-nowrap ${
                        canAfford
                          ? 'bg-[#f5b301] text-[#23160a] shadow-[0_4px_0_#a36800] hover:bg-[#ffc42b]'
                          : 'bg-white/10 text-[#9e8b76] cursor-not-allowed'
                      }`}
                    >
                      <ArrowUpCircle className="w-4 h-4" />
                      <span>☆{nextTier.cost} でアップデート</span>
                    </button>
                    {!canAfford && (
                      <span className="text-center sm:text-right text-[11px] text-[#e0b892] font-num">
                        あと ☆{nextTier.cost - available} 個必要
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-center sm:justify-end gap-1.5 text-sm font-bold text-[#8ce6ba]">
                    <Check className="w-4 h-4" />
                    強化完了
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
