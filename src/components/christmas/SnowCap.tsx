'use client';

import React from 'react';
import clsx from 'clsx';

export interface SnowCapProps {
  /** 'ledge' sits slightly above the top border & drapes over; 'inside' hugs top edge inside overflow-hidden containers; 'rail' is tuned for 26px WordRails */
  position?: 'ledge' | 'inside' | 'rail';
  /** Wave pattern variation so adjacent cards have distinct snowdrift silhouettes */
  seed?: 0 | 1 | 2;
  className?: string;
}

export default function SnowCap({
  position = 'ledge',
  seed = 0,
  className,
}: SnowCapProps) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'pointer-events-none select-none',
        position === 'ledge' &&
          'absolute -top-[18px] left-[6px] right-[6px] h-[28px] z-30',
        position === 'inside' && 'absolute top-0 left-0 right-0 h-[26px] z-30',
        position === 'rail' && 'absolute top-0 left-0 right-0 h-[15px] z-20',
        className
      )}
    >
      <canvas
        data-snow-canvas={position}
        data-snow-seed={seed}
        className="w-full h-full block"
      />
    </div>
  );
}
