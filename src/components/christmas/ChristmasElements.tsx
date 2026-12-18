'use client';

import React from 'react';
import clsx from 'clsx';
import { useFestive } from '@/lib/festive';

export function SantaHat({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      aria-hidden="true"
      className={clsx('pointer-events-none select-none', className)}
      style={{
        filter:
          'drop-shadow(0 2px 4px color-mix(in srgb, var(--fg) 12%, transparent))',
        ...style,
      }}
    >
      {/* Hat Crown */}
      <path
        d="M11 37C13 18 26 6 43 6C50 6 55 10 57 16C51 14 45 16 43 21C40 28 43 35 46 37H11Z"
        fill="var(--festive-berry)"
      />
      <path
        d="M43 6C50 6 55 10 57 16C52 14 46 15 43 19C39 14 36 10 43 6Z"
        fill="var(--festive-berry-deep)"
      />
      {/* Subtle highlight fold */}
      <path
        d="M18 33C20 20 28 12 39 11"
        stroke="var(--festive-snow)"
        strokeOpacity="0.28"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Soft Curved Fur Brim */}
      <path
        d="M7 38.5C7 35.2 9.6 33 13 33C22 31.6 33 31.6 43 33C46.4 33 49 35.2 49 38.5C49 41.8 46.4 44.2 43 44.2C33 43.2 22 43.2 13 44.2C9.6 44.2 7 41.8 7 38.5Z"
        fill="var(--festive-snow)"
        stroke="var(--festive-frost)"
        strokeWidth="1.2"
      />
      {/* Pom-Pom */}
      <circle
        cx="55.5"
        cy="17.5"
        r="6.2"
        fill="var(--festive-snow)"
        stroke="var(--festive-frost)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function HollySprig({ className }: { className?: string }) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  return (
    <svg
      viewBox="0 0 40 28"
      fill="none"
      aria-hidden="true"
      className={clsx('pointer-events-none select-none', className)}
    >
      {/* Left Holly Leaf */}
      <path
        d="M19 15C14 14 10 17 5 14C7 10 6 6 3 4C8 4 12 2 16 6C18 9 19 12 19 15Z"
        fill="var(--festive-pine)"
      />
      <path
        d="M18 14L7 7"
        stroke="var(--accent)"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Right Holly Leaf */}
      <path
        d="M21 15C26 14 30 17 35 14C33 10 34 6 37 4C32 4 28 2 24 6C22 9 21 12 21 15Z"
        fill="var(--festive-pine-deep)"
      />
      <path
        d="M22 14L33 7"
        stroke="var(--accent)"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Three Berries */}
      <circle cx="20" cy="14" r="3" fill="var(--festive-berry)" />
      <circle cx="17.2" cy="17.8" r="2.6" fill="var(--festive-berry)" />
      <circle cx="22.8" cy="17.8" r="2.6" fill="var(--festive-berry-deep)" />
      <circle
        cx="19.1"
        cy="13.1"
        r="0.8"
        fill="var(--festive-snow)"
        fillOpacity="0.6"
      />
    </svg>
  );
}

export function HangingOrnament({
  className,
  color = 'crimson',
}: {
  className?: string;
  color?: 'crimson' | 'gold' | 'pine';
}) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  const palette = {
    crimson: {
      body: 'var(--festive-berry)',
      shade: 'var(--festive-berry-deep)',
      shine: 'var(--festive-snow)',
    },
    gold: {
      body: 'var(--festive-lamp)',
      shade: 'color-mix(in srgb, var(--festive-lamp) 72%, var(--fg))',
      shine: 'var(--festive-snow)',
    },
    pine: {
      body: 'var(--festive-pine)',
      shade: 'var(--festive-pine-deep)',
      shine: 'var(--festive-snow)',
    },
  }[color];

  return (
    <svg
      viewBox="0 0 36 62"
      fill="none"
      aria-hidden="true"
      className={clsx(
        'christmas-sway pointer-events-none select-none origin-top',
        className
      )}
    >
      {/* Hanging Thread */}
      <line
        x1="18"
        y1="0"
        x2="18"
        y2="20"
        stroke="var(--fg-muted)"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      {/* Pine Needles at Top */}
      <path
        d="M18 8C13 6 9 7 6 10M18 8C23 6 27 7 30 10M18 11C14 11 11 13 9 16M18 11C22 11 25 13 27 16"
        stroke="var(--festive-pine)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Cap */}
      <rect
        x="14.5"
        y="19"
        width="7"
        height="4"
        rx="1.2"
        fill="var(--festive-lamp)"
      />
      <circle
        cx="18"
        cy="17.5"
        r="2"
        stroke="var(--festive-lamp)"
        strokeWidth="1.2"
        fill="none"
      />
      {/* Bauble Sphere */}
      <circle cx="18" cy="37" r="14" fill={palette.body} />
      <path
        d="M27 27C31 32 30 43 22 49C18 51 12 50 9 46C15 48 23 43 26 35C27 32 27 29 27 27Z"
        fill={palette.shade}
        fillOpacity="0.45"
      />
      {/* Delicate Snowflake Band */}
      <path
        d="M6.5 37H29.5"
        stroke="var(--bg)"
        strokeOpacity="0.35"
        strokeWidth="1.2"
        strokeDasharray="2 3"
      />
      {/* Specular Highlight */}
      <ellipse
        cx="13"
        cy="31"
        rx="2.6"
        ry="4.2"
        transform="rotate(-24 13 31)"
        fill={palette.shine}
        fillOpacity="0.42"
      />
    </svg>
  );
}

export function SnowflakeMark({ className }: { className?: string }) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={clsx('pointer-events-none select-none', className)}
    >
      <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" />
      <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5M4.5 9.5L7 12l-2.5 2.5M19.5 9.5L17 12l2.5 2.5" />
    </svg>
  );
}

export function MinimalChristmasTree({ className }: { className?: string }) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  return (
    <svg
      viewBox="0 0 48 58"
      fill="none"
      aria-hidden="true"
      className={clsx('pointer-events-none select-none', className)}
    >
      {/* Top Star */}
      <path
        d="M24 2L25.8 6.4L30.5 6.8L26.9 9.9L28 14.5L24 12L20 14.5L21.1 9.9L17.5 6.8L22.2 6.4L24 2Z"
        fill="var(--festive-lamp)"
      />
      {/* Top Tier */}
      <path d="M24 13L33 25H15L24 13Z" fill="var(--festive-pine)" />
      {/* Middle Tier */}
      <path
        d="M24 21L37 36H11L24 21Z"
        fill="color-mix(in srgb, var(--festive-pine) 55%, var(--festive-pine-deep))"
      />
      {/* Bottom Tier */}
      <path d="M24 30L42 47H6L24 30Z" fill="var(--festive-pine-deep)" />
      {/* Snow Trim Dusting */}
      <path
        d="M17.5 24.5C20 26 22.5 24 24.5 25.5C26.5 27 29 24.5 31 25"
        stroke="var(--festive-frost-soft)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M12.5 35.5C16 37 19.5 34.5 23.5 36.2C27.5 37.8 31.5 35 35.5 35.8"
        stroke="var(--festive-frost-soft)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Tiny Ornament Dots */}
      <circle cx="22" cy="28" r="1.7" fill="var(--festive-berry)" />
      <circle cx="28" cy="33" r="1.7" fill="var(--festive-lamp)" />
      <circle cx="18" cy="40" r="1.7" fill="var(--festive-berry)" />
      <circle cx="26" cy="42" r="1.7" fill="var(--festive-frost-soft)" />
      <circle cx="32" cy="43" r="1.7" fill="var(--festive-lamp)" />
      {/* Trunk */}
      <rect x="21" y="47" width="6" height="8" rx="1" fill="var(--festive-bark)" />
    </svg>
  );
}

const BULB_COLORS = [
  'var(--festive-lamp)',
  'var(--festive-berry)',
  'var(--accent)',
  'var(--festive-contour)',
  'var(--festive-pine)',
];

export function NavFairyLights() {
  const isFestive = useFestive();
  if (!isFestive) return null;

  const bulbs = Array.from({ length: 18 }, (_, idx) => ({
    x: 40 + idx * 84,
    y: idx % 2 === 0 ? 7 : 10,
    color: BULB_COLORS[idx % BULB_COLORS.length],
    delay: `${(idx * 0.35) % 2.8}s`,
  }));

  return (
    <div
      aria-hidden="true"
      className="absolute -bottom-[11px] left-0 right-0 h-[14px] pointer-events-none select-none overflow-hidden z-10"
    >
      <svg
        viewBox="0 0 1512 16"
        preserveAspectRatio="none"
        className="w-full h-full block"
      >
        <path
          d="M0,1 Q42,10 84,1 Q126,10 168,1 Q210,10 252,1 Q294,10 336,1 Q378,10 420,1 Q462,10 504,1 Q546,10 588,1 Q630,10 672,1 Q714,10 756,1 Q798,10 840,1 Q882,10 924,1 Q966,10 1008,1 Q1050,10 1092,1 Q1134,10 1176,1 Q1218,10 1260,1 Q1302,10 1344,1 Q1386,10 1428,1 Q1470,10 1512,1"
          fill="none"
          stroke="var(--fg)"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
      </svg>
      <div className="absolute inset-0 flex items-start justify-around px-4">
        {bulbs.map((bulb, i) => (
          <span
            key={i}
            className="christmas-twinkle inline-block w-[6px] h-[6px] rounded-full mt-[4px]"
            style={{
              backgroundColor: bulb.color,
              boxShadow: `0 0 6px ${bulb.color}`,
              animationDelay: bulb.delay,
            }}
          />
        ))}
      </div>
    </div>
  );
}
