'use client';

import React from 'react';
import clsx from 'clsx';
import { useFestive } from '@/lib/festive';

export interface SnowCapProps {
  /** 'ledge' sits slightly above the top border & drapes over; 'inside' hugs top edge inside overflow-hidden containers; 'rail' is tuned for 26px WordRails; 'cover' fills a locked card surface with brushable snow */
  position?: 'ledge' | 'inside' | 'rail' | 'cover';
  /** Wave pattern variation so adjacent cards have distinct snowdrift silhouettes */
  seed?: 0 | 1 | 2;
  /** Optional starting fill level in [0..1] */
  initialLevel?: number;
  className?: string;
}

export default function SnowCap({
  position = 'ledge',
  seed = 0,
  initialLevel,
  className,
}: SnowCapProps) {
  const isFestive = useFestive();
  if (!isFestive) return null;

  return (
    <div
      aria-hidden="true"
      className={clsx(
        'pointer-events-none select-none',
        position === 'ledge' &&
          'absolute -top-[18px] left-[6px] right-[6px] h-[28px] z-30',
        position === 'inside' && 'absolute top-0 left-0 right-0 h-[26px] z-30',
        position === 'rail' && 'absolute top-0 left-0 right-0 h-[15px] z-20',
        position === 'cover' && 'absolute inset-0 z-20',
        className
      )}
    >
      <canvas
        data-snow-canvas={position}
        data-snow-seed={seed}
        data-snow-initial={
          typeof initialLevel === 'number' ? String(initialLevel) : undefined
        }
        className="w-full h-full block"
      />
    </div>
  );
}
