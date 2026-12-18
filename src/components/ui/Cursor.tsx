'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import clsx from 'clsx';
import { POINTER_HAND_PATH, POINTER_VIEWBOX } from './cursorPath';
import { useFestive, useSnowEnabled } from '@/lib/festive';

type CursorMode = 'default' | 'pointer' | 'view' | 'brush';

export default function Cursor() {
  const cursorRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<CursorMode>('default');
  const viewTextRef = useRef<string>('VIEW');
  const viewSubtextRef = useRef<string>('');

  const isFestive = useFestive();
  const snowEnabled = useSnowEnabled();
  const brushAllowedRef = useRef(false);

  const [mode, setMode] = useState<CursorMode>('default');
  const [viewText, setViewText] = useState<string>('VIEW');
  const [viewSubtext, setViewSubtext] = useState<string>('');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    brushAllowedRef.current = isFestive && snowEnabled && !reduced;
  }, [isFestive, snowEnabled]);

  useEffect(() => {
    const checkEnabled = () => {
      return (
        window.innerWidth >= 810 &&
        !window.matchMedia('(hover: none) and (pointer: coarse)').matches
      );
    };

    if (!checkEnabled()) {
      return;
    }

    const cursor = cursorRef.current;
    if (!cursor) return;

    gsap.set(cursor, { xPercent: 0, yPercent: 0 });

    const xTo = gsap.quickTo(cursor, 'x', { duration: 0.2, ease: 'power3' });
    const yTo = gsap.quickTo(cursor, 'y', { duration: 0.2, ease: 'power3' });

    let capCanvases: HTMLCanvasElement[] = [];
    const refreshCapCanvases = () => {
      capCanvases = Array.from(
        document.querySelectorAll<HTMLCanvasElement>('[data-snow-canvas]')
      );
    };
    refreshCapCanvases();

    const observer = new MutationObserver(refreshCapCanvases);
    observer.observe(document.body, { childList: true, subtree: true });

    const isInsideSnowCap = (x: number, y: number): boolean => {
      if (!brushAllowedRef.current || capCanvases.length === 0) return false;
      for (let i = 0; i < capCanvases.length; i++) {
        const capCanvas = capCanvases[i];
        const capRect = capCanvas.getBoundingClientRect();
        if (capRect.width <= 0) continue;
        if (
          x >= capRect.left - 14 &&
          x <= capRect.right + 14 &&
          y >= capRect.top - 14 &&
          y <= capRect.bottom + 14
        ) {
          const collector = capCanvas.closest<HTMLElement>('[data-snow-collect]');
          const isFixed = collector?.dataset.snowCollect === 'fixed';
          const topBound = collector ? collector.getBoundingClientRect().top : capRect.top;
          if (!isFixed && topBound < 76) continue;
          return true;
        }
      }
      return false;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!checkEnabled()) {
        setIsVisible(false);
        return;
      }
      setIsVisible(true);
      xTo(e.clientX);
      yTo(e.clientY);

      const target = e.target as Element | null;
      if (!target) return;

      const viewTarget = target.closest('[data-cursor="view"], [data-cursor-text]');
      const isView = viewTarget !== null;
      const isClickable =
        !isView &&
        target.closest(
          'a, button, [role="button"], [data-cursor="link"], [data-cursor="pointer"], .cursor-pointer, input, select, textarea, label, summary'
        ) !== null;

      let nextMode: CursorMode = 'default';
      let nextViewText = 'VIEW';
      let nextViewSubtext = '';

      if (isView && viewTarget) {
        nextMode = 'view';
        const customText = viewTarget.getAttribute('data-cursor-text');
        if (customText) {
          nextViewText = customText;
        }
        const customSubtext = viewTarget.getAttribute('data-cursor-subtext');
        if (customSubtext) {
          nextViewSubtext = customSubtext;
        }
      } else if (isClickable) {
        nextMode = 'pointer';
      } else if (isInsideSnowCap(e.clientX, e.clientY)) {
        nextMode = 'brush';
      }

      if (modeRef.current !== nextMode) {
        modeRef.current = nextMode;
        setMode(nextMode);
      }

      if (viewTextRef.current !== nextViewText) {
        viewTextRef.current = nextViewText;
        setViewText(nextViewText);
      }

      if (viewSubtextRef.current !== nextViewSubtext) {
        viewSubtextRef.current = nextViewSubtext;
        setViewSubtext(nextViewSubtext);
      }
    };

    const handleMouseLeave = () => {
      setIsVisible(false);
    };

    const handleMouseEnter = () => {
      if (checkEnabled()) {
        setIsVisible(true);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    document.documentElement.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      document.documentElement.removeEventListener('mouseenter', handleMouseEnter);
      observer.disconnect();
    };
  }, []);

  const effectiveMode: CursorMode =
    mode === 'brush' && (!isFestive || !snowEnabled) ? 'default' : mode;

  return (
    <div
      ref={cursorRef}
      data-cursor-mode={effectiveMode}
      className={clsx(
        'fixed top-0 left-0 pointer-events-none z-[99999] will-change-transform select-none hidden min-[810px]:block',
        !isVisible && 'opacity-0'
      )}
      style={{
        transition: 'opacity 180ms ease',
        mixBlendMode: 'difference',
      }}
    >
      {/* 1. Default & Brush State: 10px circle dot that stretches into a 34x7px brush pill over snow caps */}
      <div
        className={clsx(
          'absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white will-change-transform',
          effectiveMode === 'brush'
            ? 'w-[34px] h-[7px] scale-100 opacity-100 transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
            : effectiveMode === 'default'
              ? 'w-[10px] h-[10px] scale-100 opacity-100 transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
              : 'w-[10px] h-[10px] scale-0 opacity-0 transition-all duration-180 ease-in pointer-events-none'
        )}
      />

      {/* 2. Pointer Hand State: Vector filled with #FFFFFF under mix-blend-mode: difference */}
      <div
        className={clsx(
          'absolute top-0 left-0 will-change-transform origin-[3.2px_0px]',
          effectiveMode === 'pointer'
            ? 'scale-100 opacity-100 rotate-0 -translate-x-[3.2px] -translate-y-0 transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
            : 'scale-0 opacity-0 -rotate-12 -translate-x-[3.2px] -translate-y-0 transition-all duration-180 ease-in pointer-events-none'
        )}
      >
        <svg
          width="18"
          height="20"
          viewBox={POINTER_VIEWBOX}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="block pointer-events-none select-none"
        >
          <path
            d={POINTER_HAND_PATH}
            fill="#FFFFFF"
          />
        </svg>
      </div>

      {/* 3. View State: Pill centered at mouse with difference inversion */}
      <div
        className={clsx(
          'absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-[999px] flex items-center justify-center transition-all duration-200 ease-out overflow-hidden will-change-transform bg-white text-black',
          viewSubtext ? 'px-[22px] py-[8px] min-h-[46px]' : 'px-4 h-[34px] min-w-[72px]',
          effectiveMode === 'view'
            ? 'scale-100 opacity-100'
            : 'scale-0 opacity-0 pointer-events-none'
        )}
      >
        {viewSubtext ? (
          <div className="flex flex-col items-center justify-center text-center leading-snug">
            <span className="text-[14.5px] font-semibold whitespace-nowrap tracking-[-0.015em] leading-tight text-black">
              {viewText}
            </span>
            <span className="text-[11.5px] whitespace-nowrap font-normal pt-0.5 leading-tight text-[#444444]">
              {viewSubtext}
            </span>
          </div>
        ) : (
          <span
            className={clsx(
              'text-[12.5px] select-none font-semibold whitespace-nowrap text-black',
              viewText === 'VIEW' ? 'uppercase tracking-wider' : 'tracking-[-0.01em]'
            )}
          >
            {viewText}
          </span>
        )}
      </div>
    </div>
  );
}
