import React from 'react';
import clsx from 'clsx';
import Marquee from '@/components/ui/Marquee';
import SnowCap from '@/components/christmas/SnowCap';

export interface WordRailProps {
  items: string[];
  className?: string;
  contentClassName?: string;
}

export default function WordRail({ items, className, contentClassName }: WordRailProps) {
  return (
    <div
      data-snow-collect
      className={clsx(
        'relative z-0 w-full h-[26px] bg-rail-bg text-rail-fg select-none overflow-hidden',
        className
      )}
    >
      <SnowCap position="rail" seed={1} />
      {/* 1. Desktop & Tablet Static Row (>=810px) */}
      <div
        className={clsx(
          'hidden min-[810px]:flex w-full h-full items-center justify-around',
          contentClassName
        )}
      >
        {items.map((item, idx) => (
          <span
            key={idx}
            className="font-semibold text-rail-fg tracking-normal text-[11px] xl:text-[13px] whitespace-nowrap"
          >
            {item}
          </span>
        ))}
      </div>

      {/* 2. Mobile Auto-Marquee (<=809px) */}
      <div className="block min-[810px]:hidden w-full h-full">
        <Marquee speed={18}>
          <div className="flex items-center gap-8 pr-8">
            {items.map((item, idx) => (
              <span
                key={idx}
                className="font-semibold text-rail-fg tracking-normal text-[11px] whitespace-nowrap"
              >
                {item}
              </span>
            ))}
          </div>
        </Marquee>
      </div>
    </div>
  );
}
