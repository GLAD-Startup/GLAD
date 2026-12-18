'use client';

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SantaHat, SnowflakeMark } from '@/components/christmas/ChristmasElements';
import { useFestive, useSnowEnabled } from '@/lib/festive';

const BLIZZARD_COOLDOWN_MS = 20_000;

export default function Wordmark() {
  const isFestive = useFestive();
  const snowEnabled = useSnowEnabled();
  const containerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const hatWobbleRef = useRef<HTMLSpanElement>(null);
  const wobbleTlRef = useRef<gsap.core.Timeline | null>(null);
  const lastBlizzardRef = useRef<number>(-BLIZZARD_COOLDOWN_MS);

  const handleHatClick = () => {
    if (!isFestive || !snowEnabled) return;
    if (
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const now = performance.now();
    if (now - lastBlizzardRef.current < BLIZZARD_COOLDOWN_MS) return;
    lastBlizzardRef.current = now;

    if (hatWobbleRef.current) {
      wobbleTlRef.current?.kill();
      wobbleTlRef.current = gsap
        .timeline()
        .to(hatWobbleRef.current, {
          rotation: -14,
          scaleY: 1.08,
          duration: 0.1,
          ease: 'power2.out',
        })
        .to(hatWobbleRef.current, {
          rotation: 11,
          scaleY: 0.96,
          duration: 0.13,
          ease: 'sine.inOut',
        })
        .to(hatWobbleRef.current, {
          rotation: -7,
          scaleY: 1.03,
          duration: 0.12,
          ease: 'sine.inOut',
        })
        .to(hatWobbleRef.current, {
          rotation: 4,
          scaleY: 0.99,
          duration: 0.11,
          ease: 'sine.inOut',
        })
        .to(hatWobbleRef.current, {
          rotation: 0,
          scaleY: 1,
          duration: 0.14,
          ease: 'power2.out',
        });
    }

    window.dispatchEvent(new CustomEvent('glad-snow-blizzard'));
  };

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

    return () => {
      ctx.revert();
      wobbleTlRef.current?.kill();
    };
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
          {isFestive && (
            <button
              type="button"
              onClick={handleHatClick}
              aria-label="Let it snow"
              className="absolute z-30 appearance-none bg-transparent border-0 p-0 m-0 cursor-pointer"
              style={{
                top: '-0.095em',
                left: '-0.02em',
                width: '0.32em',
                height: '0.26em',
                transform: 'rotate(-20deg)',
                transformOrigin: '50% 80%',
              }}
            >
              <span
                ref={hatWobbleRef}
                className="block w-full h-full pointer-events-none"
                style={{ transformOrigin: '50% 80%' }}
              >
                <SantaHat className="w-full h-full block" />
              </span>
            </button>
          )}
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
