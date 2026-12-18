'use client';

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SantaHat, SnowflakeMark } from '@/components/christmas/ChristmasElements';

export default function Wordmark() {
  const containerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      if (!wordmarkRef.current || !containerRef.current) return;

      gsap.fromTo(
        wordmarkRef.current,
        { xPercent: -3 },
        {
          xPercent: 3,
          ease: 'none',
          scrollTrigger: {
            trigger: containerRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        }
      );
    });

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={containerRef}
      className="relative z-20 w-full overflow-visible pt-[36px] md:pt-[48px] xl:pt-[60px] px-[20px] md:px-[28px] xl:px-[40px] pb-[36px] md:pb-[48px] xl:pb-[60px] bg-transparent flex justify-center items-center select-none"
    >
      <div
        ref={wordmarkRef}
        data-intro="wordmark"
        className="t-wordmark font-normal text-fg text-center whitespace-nowrap"
        style={{
          fontSize: 'clamp(48px, 15.2vw, 320px)',
          lineHeight: 0.80,
          letterSpacing: '-0.045em',
          transformOrigin: 'center center',
        }}
      >
        <span className="relative inline-block">
          <SantaHat
            className="absolute z-30"
            style={{
              top: '-0.095em',
              left: '-0.02em',
              width: '0.32em',
              height: '0.26em',
              transform: 'rotate(-20deg)',
              transformOrigin: '50% 80%',
            }}
          />
          <span>GLAD</span>
        </span>{' '}
        <span className="relative inline-block">
          {/* Base dim layer during drop and hold */}
          <span
            data-intro="studio-base"
            aria-hidden="true"
            className="inline-block select-none transition-opacity duration-300"
            style={{
              paddingTop: '0.10em',
              paddingBottom: '0.28em',
              marginTop: '-0.10em',
              marginBottom: '-0.28em',
              paddingRight: '0.04em',
              paddingLeft: '0.02em',
            }}
          >
            Studio
          </span>
          {/* Dynamic gradient fill layer that wipes from bottom to top */}
          <span
            data-intro="studio-gradient"
            className="studio-gradient-text absolute inset-0 select-none will-change-[clip-path]"
          >
            Studio
          </span>
        </span>
        <sup
          className="tracking-normal font-normal ml-0.5 relative inline-flex items-center gap-[0.08em]"
          style={{ fontSize: '0.30em', verticalAlign: 'super' }}
        >
          <span>®</span>
          <SnowflakeMark className="w-[0.55em] h-[0.55em] text-accent opacity-80" />
        </sup>
      </div>
    </section>
  );
}
