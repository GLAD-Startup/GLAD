'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Set this constant to true to play the intro animation on every single page load / refresh.
 * When false, the intro runs once per session via sessionStorage('glad-intro-played').
 */
export const PLAY_INTRO_EVERY_LOAD = false;

const INTRO_STORAGE_KEY = 'glad-intro-played';

function readIntroPlayed(): boolean {
  try {
    return Boolean(window.sessionStorage.getItem(INTRO_STORAGE_KEY));
  } catch {
    return false;
  }
}

function markIntroPlayed(): void {
  try {
    window.sessionStorage.setItem(INTRO_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface HeroIntroProps {
  children: React.ReactNode;
}

export default function HeroIntro({ children }: HeroIntroProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useIsomorphicLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const hasPlayed = !PLAY_INTRO_EVERY_LOAD && readIntroPlayed();

    // If reduced motion or already played, skip timeline, remove armed class, and leave scroll unlocked
    if (prefersReducedMotion || hasPlayed) {
      document.documentElement.classList.remove('intro-armed');
      const videos = document.querySelectorAll<HTMLVideoElement>(
        '[data-intro="video-card"] video'
      );
      videos.forEach((video) => {
        video.play().catch(() => {});
      });
      const navEl = document.querySelector('[data-intro="nav"]');
      if (navEl) {
        gsap.set(navEl, { clearProps: 'opacity,transform' });
      }
      const studioBase = document.querySelector('[data-intro="studio-base"]');
      if (studioBase instanceof HTMLElement) {
        studioBase.style.opacity = '0';
      }
      const headlineLines = document.querySelectorAll(
        '[data-intro="headline-line"]'
      );
      if (headlineLines.length > 0) {
        gsap.set(headlineLines, { clearProps: 'opacity,transform' });
      }
      const heroOrnaments = document.querySelectorAll(
        '[data-intro="hero-ornament"]'
      );
      if (heroOrnaments.length > 0) {
        gsap.set(heroOrnaments, { clearProps: 'opacity,transform' });
      }
      return;
    }

    let tl: gsap.core.Timeline | null = null;
    let ctx: gsap.Context | null = null;
    let isCancelled = false;

    const runIntro = async () => {
      // 1. Wait for document.fonts.ready (only yield if fonts are not already loaded)
      if ('fonts' in document && document.fonts.status !== 'loaded') {
        await document.fonts.ready;
      }

      if (isCancelled) return;

      // 2. Allow normal user scroll during intro (no scroll lock)

      ctx = gsap.context(() => {
        // Query elements by data-intro attributes
        const nav = document.querySelector('[data-intro="nav"]');
        const wordmark = document.querySelector('[data-intro="wordmark"]');
        const studioGradient = document.querySelector(
          '[data-intro="studio-gradient"], [data-intro="glad-gradient"]'
        );
        const studioBase = document.querySelector('[data-intro="studio-base"]');
        const wordmarkDividers = document.querySelectorAll(
          '[data-intro="wordmark-divider"]'
        );
        const videoCard = document.querySelector('[data-intro="video-card"]');
        const videos = document.querySelectorAll<HTMLVideoElement>(
          '[data-intro="video-card"] video'
        );
        const wordRail = document.querySelector('[data-intro="word-rail"]');
        const headlineLines = document.querySelectorAll(
          '[data-intro="headline-line"]'
        );
        const eyebrow = document.querySelector('[data-intro="eyebrow"]');
        const heroOrnaments = document.querySelectorAll(
          '[data-intro="hero-ornament"]'
        );

        // Add will-change for the duration only (removed in onComplete)
        if (wordmark instanceof HTMLElement) {
          wordmark.style.willChange = 'transform, color';
          wordmark.style.transformOrigin = 'center center';
        }

        // Ensure all videos are playing
        videos.forEach((video) => {
          video.play().catch(() => {});
        });

        // Set initial GSAP values matching the from states
        if (nav) {
          gsap.set(nav, {
            opacity: 0,
            y: -24,
          });
        }

        gsap.set(wordmark, {
          y: -500,
          opacity: 0,
          scale: 0.72,
          color: '#A8A8AD', // var(--fg-dim)
          transformOrigin: 'center center',
        });

        if (studioGradient) {
          gsap.set(studioGradient, {
            clipPath: 'inset(-20% 0 -30% 100%)',
          });
        }

        if (wordmarkDividers.length > 0) {
          gsap.set(wordmarkDividers, {
            scaleX: 0,
            transformOrigin: 'center center',
          });
        }

        gsap.set(videoCard, {
          y: 26,
          scale: 0.94,
          opacity: 0,
        });

        gsap.set(wordRail, {
          clipPath: 'inset(0 100% 0 0)',
        });

        gsap.set(headlineLines, {
          yPercent: 125,
          opacity: 0,
        });

        gsap.set(eyebrow, {
          opacity: 0,
        });

        if (heroOrnaments.length > 0) {
          gsap.set(heroOrnaments, {
            opacity: 0,
            y: -18,
            scaleY: 0.72,
            transformOrigin: 'top center',
          });
        }

        // Remove CSS armed class in the same frame GSAP timeline takes control
        document.documentElement.classList.remove('intro-armed');

        // Create the sequence timeline
        tl = gsap.timeline({
          onComplete: () => {
            // Unlock scroll immediately
            document.body.style.overflow = '';
            const activeLenis = (
              window as unknown as { lenis?: { start: () => void } }
            ).lenis;
            if (activeLenis) {
              activeLenis.start();
            }

            // Clear residual GSAP inline styles on studioGradient and nav
            if (studioGradient) {
              gsap.set(studioGradient, { clearProps: 'clipPath' });
            }
            if (studioBase instanceof HTMLElement) {
              studioBase.style.opacity = '0';
            }
            if (nav) {
              gsap.set(nav, { clearProps: 'opacity,transform' });
            }
            if (headlineLines.length > 0) {
              gsap.set(headlineLines, { clearProps: 'opacity,transform' });
            }
            if (heroOrnaments.length > 0) {
              gsap.set(heroOrnaments, { clearProps: 'opacity,transform' });
            }

            // Mark session as played
            if (!PLAY_INTRO_EVERY_LOAD) {
              markIntroPlayed();
            }

            // Refresh ScrollTrigger calculations
            ScrollTrigger.refresh();

            // Notify components (like CyclingWord) that intro reveal is complete
            window.dispatchEvent(new CustomEvent('glad-intro-complete'));
          },
        });

        // Mark played only once real playback has progressed past mount/StrictMode
        if (!PLAY_INTRO_EVERY_LOAD) {
          tl.call(() => markIntroPlayed(), undefined, 0.5);
        }

        // 0.45s: Wordmark — drop smoothly from above into the temporary shifted-up position
        tl.to(
          wordmark,
          {
            y: -140,
            opacity: 1,
            duration: 1.15,
            ease: 'power3.out',
          },
          0.45
        );

        // 0.95s - 2.75s: Studio gradient fill animation: slower right-to-left wipe (inset(-20% 0 -30% 100%) -> inset(-20% 0 -30% 0%))
        if (studioGradient) {
          tl.to(
            studioGradient,
            {
              clipPath: 'inset(-20% 0 -30% 0%)',
              duration: 1.80,
              ease: 'power1.inOut',
            },
            0.95
          );
        }

        // 2.75s: Wordmark — zoom & settle: y: -140 -> 0, scale: 0.72 -> 1, color: var(--fg-dim) -> var(--fg) (#0A0A0B)
        tl.to(
          wordmark,
          {
            y: 0,
            scale: 1,
            color: '#0A0A0B',
            duration: 0.90,
            ease: 'expo.out',
          },
          2.75
        );

        // 2.75s: Studio base — fade out base text underneath to eliminate any edge bleeding
        if (studioBase) {
          tl.to(
            studioBase,
            {
              opacity: 0,
              duration: 0.35,
              ease: 'power1.out',
            },
            2.75
          );
        }

        // 2.75s: Wordmark dividers: scaleX: 0 -> 1 from center
        if (wordmarkDividers.length > 0) {
          tl.to(
            wordmarkDividers,
            {
              scaleX: 1,
              duration: 0.90,
              ease: 'expo.out',
            },
            2.75
          );
        }

        // 3.45s: Video card: y: 26px, scale: 0.94, opacity: 0 -> y: 0, scale: 1, opacity: 1
        tl.to(
          videoCard,
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.60,
            ease: 'power3.out',
            onStart: () => {
              videos.forEach((video) => {
                video.play().catch(() => {});
              });
            },
          },
          3.45
        );

        // 3.59s: Word rail: clip-path: inset(0 100% 0 0) -> inset(0 0% 0 0)
        tl.to(
          wordRail,
          {
            clipPath: 'inset(0 0% 0 0)',
            duration: 0.55,
            ease: 'power3.inOut',
          },
          3.59
        );

        // 3.73s: Headline: per-line mask reveal y: 125% -> y: 0, opacity: 0 -> 1, stagger: 0.06s
        tl.to(
          headlineLines,
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.06,
            ease: 'power3.out',
            clearProps: 'opacity,transform',
          },
          3.73
        );

        // 3.95s: Eyebrow row: opacity: 0 -> 1
        tl.to(
          eyebrow,
          {
            opacity: 1,
            duration: 0.40,
            ease: 'power1.out',
          },
          3.95
        );

        // 4.05s: Header Nav — slide and fade down smoothly into place after hero animation
        if (nav) {
          tl.to(
            nav,
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: 'power3.out',
              clearProps: 'opacity,transform',
            },
            4.05
          );
        }

        // 4.65s: Hero hanging ornaments — drop in from the header rail once Nav has appeared
        if (heroOrnaments.length > 0) {
          tl.to(
            heroOrnaments,
            {
              y: 0,
              scaleY: 1,
              opacity: 1,
              duration: 0.6,
              stagger: 0.12,
              ease: 'back.out(1.5)',
              clearProps: 'opacity,transform',
            },
            4.65
          );
        }
      });
    };

    runIntro();

    return () => {
      isCancelled = true;
      if (tl) tl.kill();
      if (ctx) ctx.revert();
      document.body.style.overflow = '';
      if (!ctx) {
        return;
      }
      document.documentElement.classList.remove('intro-armed');
      const navEl = document.querySelector('[data-intro="nav"]');
      if (navEl) {
        gsap.set(navEl, { clearProps: 'opacity,transform' });
      }
      const studioBase = document.querySelector('[data-intro="studio-base"]');
      if (studioBase instanceof HTMLElement) {
        studioBase.style.opacity = '';
      }
      const headlineLines = document.querySelectorAll(
        '[data-intro="headline-line"]'
      );
      if (headlineLines.length > 0) {
        gsap.set(headlineLines, { clearProps: 'opacity,transform' });
      }
      const heroOrnaments = document.querySelectorAll(
        '[data-intro="hero-ornament"]'
      );
      if (heroOrnaments.length > 0) {
        gsap.set(heroOrnaments, { clearProps: 'opacity,transform' });
      }
    };
  }, []);

  return <div ref={containerRef}>{children}</div>;
}
