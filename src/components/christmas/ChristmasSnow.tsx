'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { useFestive, useSnowEnabled } from '@/lib/festive';

interface Flake {
  x: number;
  y: number;
  r: number;
  depth: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  isCrystal: boolean;
  rot: number;
  rotSpeed: number;
}

interface SettleSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
}

type CapPosition = 'ledge' | 'inside' | 'rail' | 'cover';

interface CapState {
  heights: Float32Array;
  cooldowns: Float32Array;
  wave: Float32Array;
  lipWave: Float32Array;
  dirty: boolean;
  accSinceDraw: number;
}

interface CollectorTarget {
  el: HTMLElement;
  rect: DOMRect;
  capCanvas: HTMLCanvasElement | null;
  capRect: DOMRect | null;
  capPos: CapPosition;
  capSeed: number;
  isFixedNav: boolean;
}

interface SnowPalette {
  snow: string;
  snowRgb: string;
  frostSoft: string;
  frostSoftRgb: string;
  frost: string;
  contourRgb: string;
  shadowRgb: string;
}

function parseCssColorToRgbTuple(raw: string, fallback: string): string {
  const val = raw.trim();
  const shortHex = /^#([0-9a-f]{3})$/i.exec(val);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('').map((c) => parseInt(c + c, 16));
    return `${r}, ${g}, ${b}`;
  }
  const fullHex = /^#([0-9a-f]{6})$/i.exec(val);
  if (fullHex) {
    const h = fullHex[1];
    return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
  }
  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(val);
  if (rgbMatch) {
    return `${Math.round(Number(rgbMatch[1]))}, ${Math.round(Number(rgbMatch[2]))}, ${Math.round(Number(rgbMatch[3]))}`;
  }
  return fallback;
}

function readSnowPalette(): SnowPalette {
  const styles = getComputedStyle(document.documentElement);
  const readVar = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;

  const snow = readVar('--festive-snow', '#FFFFFF');
  const frostSoft = readVar('--festive-frost-soft', '#ECF4FD');
  const frost = readVar('--festive-frost', '#C5DCF2');
  const contour = readVar('--festive-contour', '#749AC2');
  const fg = readVar('--fg', '#0A0A0B');

  return {
    snow,
    snowRgb: parseCssColorToRgbTuple(snow, '255, 255, 255'),
    frostSoft,
    frostSoftRgb: parseCssColorToRgbTuple(frostSoft, '236, 244, 253'),
    frost,
    contourRgb: parseCssColorToRgbTuple(contour, '116, 154, 194'),
    shadowRgb: parseCssColorToRgbTuple(fg, '10, 10, 11'),
  };
}

const COLS = 64;

function getTargetFlakeCount(width: number): number {
  const baseCount = Math.min(130, Math.max(58, Math.floor(width / 12)));
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowCores =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const lowMemory =
    typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const isConstrained = lowCores || lowMemory || width < 810;
  return isConstrained ? Math.max(20, Math.round(baseCount / 2)) : baseCount;
}

function isContactFormEngaged(): boolean {
  const active = document.activeElement;
  if (active instanceof HTMLElement) {
    const form = active.closest('form');
    if (
      form &&
      form.querySelector('#contact-name, #contact-email, #contact-description')
    ) {
      if (
        active.matches('input, textarea, select, button[type="button"]')
      ) {
        return true;
      }
    }
  }

  const contactName = document.getElementById('contact-name');
  const contactForm = contactName?.closest('form');
  if (contactForm) {
    const submitBtn = contactForm.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    );
    if (submitBtn?.disabled) return true;
  }

  return false;
}

function isCalModalOpen(): boolean {
  const modalBoxes = document.querySelectorAll<HTMLElement>('cal-modal-box');
  for (let i = 0; i < modalBoxes.length; i++) {
    const box = modalBoxes[i];
    const state = box.getAttribute('state');
    const isClosedState = state === 'closed' || state === 'prerendering';
    const isHiddenStyle =
      box.style.display === 'none' || box.style.visibility === 'hidden';
    if (!isClosedState && !isHiddenStyle) {
      return true;
    }
  }
  return false;
}

function createCapState(
  seed: number,
  initialLevel: number,
  pos: CapPosition = 'inside'
): CapState {
  const heights = new Float32Array(COLS);
  const cooldowns = new Float32Array(COLS);
  const wave = new Float32Array(COLS);
  const lipWave = new Float32Array(COLS);

  const phaseA = seed * 1.9 + 0.4;
  const phaseB = seed * 2.7 + 1.1;

  for (let i = 0; i < COLS; i++) {
    const t = i / (COLS - 1);
    const edgeFade = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const rawWave =
      0.72 +
      0.18 * Math.sin(t * Math.PI * 3 + phaseA) +
      0.1 * Math.cos(t * Math.PI * 7 + phaseB);
    wave[i] =
      pos === 'cover'
        ? 0.94 + 0.06 * Math.sin(t * Math.PI * 4 + phaseA)
        : Math.max(0.32, rawWave * (0.35 + 0.65 * edgeFade));
    lipWave[i] =
      0.55 +
      0.28 * Math.sin(t * Math.PI * 5 + phaseB) +
      0.17 * Math.cos(t * Math.PI * 9 + phaseA);
    heights[i] = initialLevel;
  }

  return {
    heights,
    cooldowns,
    wave,
    lipWave,
    dirty: true,
    accSinceDraw: 1,
  };
}

function drawCapCanvas(
  canvas: HTMLCanvasElement,
  state: CapState,
  pos: CapPosition,
  dpr: number,
  palette: SnowPalette
) {
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (cssW <= 2 || cssH <= 2) return;

  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const cctx = canvas.getContext('2d');
  if (!cctx) return;

  cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cctx.clearRect(0, 0, cssW, cssH);

  const { heights, wave, lipWave } = state;

  let hasAny = false;
  for (let i = 0; i < COLS; i++) {
    if (heights[i] > 0.015) {
      hasAny = true;
      break;
    }
  }
  if (!hasAny) {
    state.dirty = false;
    state.accSinceDraw = 0;
    return;
  }

  cctx.save();
  const grad = cctx.createLinearGradient(0, 0, 0, cssH);
  grad.addColorStop(0, palette.snow);
  grad.addColorStop(0.55, palette.frostSoft);
  grad.addColorStop(1, palette.frost);

  cctx.shadowColor = `rgba(${palette.shadowRgb}, 0.24)`;
  cctx.shadowBlur = 4;
  cctx.shadowOffsetY = 2;

  if (pos === 'ledge') {
    const baseline = cssH * 0.64;
    const maxUp = cssH * 0.6;
    const maxDown = cssH * 0.32;

    cctx.beginPath();
    for (let i = 0; i < COLS; i++) {
      const x = (i / (COLS - 1)) * cssW;
      const y = baseline - heights[i] * wave[i] * maxUp;
      if (i === 0) {
        cctx.moveTo(x, y);
      } else {
        const prevX = ((i - 1) / (COLS - 1)) * cssW;
        const prevY = baseline - heights[i - 1] * wave[i - 1] * maxUp;
        cctx.quadraticCurveTo(
          prevX,
          prevY,
          (prevX + x) * 0.5,
          (prevY + y) * 0.5
        );
      }
    }
    cctx.lineTo(cssW, baseline - heights[COLS - 1] * wave[COLS - 1] * maxUp);

    for (let i = COLS - 1; i >= 0; i--) {
      const x = (i / (COLS - 1)) * cssW;
      const y = baseline + heights[i] * lipWave[i] * maxDown;
      if (i === COLS - 1) {
        cctx.lineTo(x, y);
      } else {
        const nextX = ((i + 1) / (COLS - 1)) * cssW;
        const nextY = baseline + heights[i + 1] * lipWave[i + 1] * maxDown;
        cctx.quadraticCurveTo(
          nextX,
          nextY,
          (nextX + x) * 0.5,
          (nextY + y) * 0.5
        );
      }
    }
    cctx.closePath();

    cctx.fillStyle = grad;
    cctx.fill();

    cctx.shadowColor = 'transparent';
    cctx.strokeStyle = `rgba(${palette.contourRgb}, 0.72)`;
    cctx.lineWidth = 1.05;
    cctx.stroke();
  } else {
    const maxDepth = pos === 'cover' ? cssH * 1.02 : cssH * 0.9;

    let spanStart = -1;
    for (let i = 0; i <= COLS; i++) {
      const active = i < COLS && heights[i] > 0.015;
      if (active && spanStart === -1) {
        spanStart = i;
      } else if (!active && spanStart !== -1) {
        const spanEnd = i - 1;
        const xStart = (spanStart / (COLS - 1)) * cssW;
        const xEnd = (spanEnd / (COLS - 1)) * cssW;

        cctx.beginPath();
        cctx.moveTo(xStart, 0);
        cctx.lineTo(xEnd, 0);

        for (let k = spanEnd; k >= spanStart; k--) {
          const x = (k / (COLS - 1)) * cssW;
          const y = heights[k] * wave[k] * maxDepth;
          if (k === spanEnd) {
            cctx.lineTo(x, y);
          } else {
            const nextX = ((k + 1) / (COLS - 1)) * cssW;
            const nextY = heights[k + 1] * wave[k + 1] * maxDepth;
            cctx.quadraticCurveTo(
              nextX,
              nextY,
              (nextX + x) * 0.5,
              (nextY + y) * 0.5
            );
          }
        }
        cctx.closePath();

        cctx.fillStyle = grad;
        cctx.fill();

        cctx.save();
        cctx.shadowColor = 'transparent';
        cctx.beginPath();
        for (let k = spanStart; k <= spanEnd; k++) {
          const x = (k / (COLS - 1)) * cssW;
          const y = heights[k] * wave[k] * maxDepth;
          if (k === spanStart) {
            cctx.moveTo(x, y);
          } else {
            const prevX = ((k - 1) / (COLS - 1)) * cssW;
            const prevY = heights[k - 1] * wave[k - 1] * maxDepth;
            cctx.quadraticCurveTo(
              prevX,
              prevY,
              (prevX + x) * 0.5,
              (prevY + y) * 0.5
            );
          }
        }
        cctx.strokeStyle = `rgba(${palette.contourRgb}, 0.72)`;
        cctx.lineWidth = 1.05;
        cctx.stroke();
        cctx.restore();

        spanStart = -1;
      }
    }
  }

  cctx.restore();
  state.dirty = false;
  state.accSinceDraw = 0;
}

export default function ChristmasSnow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname();
  const refreshTargetsRef = useRef<(() => void) | null>(null);
  const capStatesRef = useRef<WeakMap<HTMLCanvasElement, CapState> | null>(null);
  const isFestive = useFestive();
  const snowEnabled = useSnowEnabled();

  useEffect(() => {
    if (!isFestive) return;
    const timer = setTimeout(() => {
      refreshTargetsRef.current?.();
    }, 120);
    return () => clearTimeout(timer);
  }, [pathname, isFestive]);

  useEffect(() => {
    if (!isFestive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!capStatesRef.current) {
      capStatesRef.current = new WeakMap<HTMLCanvasElement, CapState>();
    }
    const capStates = capStatesRef.current;
    const palette = readSnowPalette();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    if (!snowEnabled || reducedMotionQuery.matches) {
      ctx.clearRect(0, 0, width, height);
      canvas.style.opacity = '0';

      const freezeVisibleCaps = () => {
        const vh = window.innerHeight;
        document
          .querySelectorAll<HTMLCanvasElement>('[data-snow-canvas]')
          .forEach((capCanvas) => {
            const rect = capCanvas.getBoundingClientRect();
            if (rect.width <= 2 || rect.bottom < -24 || rect.top > vh + 24) {
              return;
            }
            const pos =
              (capCanvas.dataset.snowCanvas as CapPosition) || 'inside';
            const seed = Number(capCanvas.dataset.snowSeed || '0');
            const initialAttr = Number(capCanvas.dataset.snowInitial || '');
            const initialLevel =
              Number.isFinite(initialAttr) && initialAttr > 0
                ? Math.min(1, initialAttr)
                : 0.72;
            let state = capStates.get(capCanvas);
            if (!state) {
              state = createCapState(seed, initialLevel, pos);
              capStates.set(capCanvas, state);
              drawCapCanvas(capCanvas, state, pos, dpr, palette);
            } else if (
              state.dirty ||
              capCanvas.width !== Math.round(capCanvas.clientWidth * dpr)
            ) {
              drawCapCanvas(capCanvas, state, pos, dpr, palette);
            }
          });
      };

      refreshTargetsRef.current = freezeVisibleCaps;
      freezeVisibleCaps();
      const mountTimer = window.setTimeout(freezeVisibleCaps, 60);

      let lastScrollRefresh = 0;
      const onScrollFrozen = () => {
        const now = performance.now();
        if (now - lastScrollRefresh > 120) {
          lastScrollRefresh = now;
          freezeVisibleCaps();
        }
      };

      const onResizeFrozen = () => {
        resize();
        freezeVisibleCaps();
      };

      window.addEventListener('scroll', onScrollFrozen, { passive: true });
      window.addEventListener('resize', onResizeFrozen, { passive: true });

      let mutTimer: number | null = null;
      const observer = new MutationObserver(() => {
        if (mutTimer !== null) return;
        mutTimer = window.setTimeout(() => {
          mutTimer = null;
          freezeVisibleCaps();
        }, 120);
      });
      observer.observe(document.body, { childList: true, subtree: true });

      return () => {
        window.clearTimeout(mountTimer);
        if (mutTimer !== null) window.clearTimeout(mutTimer);
        window.removeEventListener('scroll', onScrollFrozen);
        window.removeEventListener('resize', onResizeFrozen);
        observer.disconnect();
      };
    }

    const makeFlake = (randomY = false): Flake => {
      const depth = Math.random();
      const isCrystal = depth > 0.84 && Math.random() > 0.35;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10 - Math.random() * 40,
        r: isCrystal ? 4.2 + depth * 2.2 : 1.5 + depth * 2.7,
        depth,
        speedY: 22 + depth * 36 + Math.random() * 14,
        driftAmp: 10 + depth * 18,
        driftFreq: 0.4 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.58 + depth * 0.38,
        isCrystal,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.7,
      };
    };

    const flakes: Flake[] = Array.from(
      { length: getTargetFlakeCount(width) },
      () => makeFlake(true)
    );
    const sparks: SettleSpark[] = [];

    let allCapCanvases: HTMLCanvasElement[] = [];
    const visibleEls = new Set<HTMLElement>();
    let targets: CollectorTarget[] = [];

    const refreshVisibleRects = () => {
      const next: CollectorTarget[] = [];
      visibleEls.forEach((el) => {
        if (!el.isConnected) {
          visibleEls.delete(el);
          return;
        }
        const rect = el.getBoundingClientRect();
        if (
          rect.width <= 12 ||
          rect.height <= 8 ||
          rect.bottom <= -24 ||
          rect.top >= height + 24
        ) {
          return;
        }
        const capCanvas = el.querySelector<HTMLCanvasElement>('[data-snow-canvas]');
        let capRect: DOMRect | null = null;
        let capPos: CapPosition = 'inside';
        let capSeed = 0;

        if (capCanvas) {
          capRect = capCanvas.getBoundingClientRect();
          capPos = (capCanvas.dataset.snowCanvas as CapPosition) || 'inside';
          capSeed = Number(capCanvas.dataset.snowSeed || '0');
          if (!capStates.has(capCanvas)) {
            const initialAttr = Number(capCanvas.dataset.snowInitial || '');
            const initialLevel =
              Number.isFinite(initialAttr) && initialAttr > 0
                ? Math.min(1, initialAttr)
                : 0.35;
            capStates.set(capCanvas, createCapState(capSeed, initialLevel, capPos));
          }
        }

        next.push({
          el,
          rect,
          capCanvas,
          capRect,
          capPos,
          capSeed,
          isFixedNav: el.dataset.snowCollect === 'fixed',
        });
      });
      targets = next;
    };

    const io = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            if (!visibleEls.has(el)) {
              visibleEls.add(el);
              changed = true;
            }
          } else if (visibleEls.delete(el)) {
            changed = true;
          }
        }
        if (changed) {
          refreshVisibleRects();
        }
      },
      { rootMargin: '24px 0px' }
    );

    const observedNodes = new WeakSet<HTMLElement>();

    const discoverCollectors = () => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-snow-collect]');
      const nextCaps: HTMLCanvasElement[] = [];

      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (!observedNodes.has(el)) {
          observedNodes.add(el);
          io.observe(el);
        }
        const capCanvas = el.querySelector<HTMLCanvasElement>('[data-snow-canvas]');
        if (capCanvas) {
          const capPos = (capCanvas.dataset.snowCanvas as CapPosition) || 'inside';
          const capSeed = Number(capCanvas.dataset.snowSeed || '0');
          if (!capStates.has(capCanvas)) {
            const initialAttr = Number(capCanvas.dataset.snowInitial || '');
            const initialLevel =
              Number.isFinite(initialAttr) && initialAttr > 0
                ? Math.min(1, initialAttr)
                : 0.35;
            capStates.set(capCanvas, createCapState(capSeed, initialLevel, capPos));
          }
          nextCaps.push(capCanvas);
        }
      }

      allCapCanvases = nextCaps;
      refreshVisibleRects();
    };

    refreshTargetsRef.current = discoverCollectors;
    // Defer initial DOM scan + cap drawing by one frame so hydration settles cleanly
    const initRaf = window.requestAnimationFrame(() => {
      discoverCollectors();
    });

    const applyBrushAt = (px: number, py: number, dtStep: number) => {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const { capCanvas, capRect, rect, isFixedNav } = target;
        if (!capCanvas || !capRect) continue;
        const state = capStates.get(capCanvas);
        if (!state) continue;

        const canWipe = isFixedNav || rect.top >= 76;
        if (
          canWipe &&
          capRect.width > 0 &&
          px >= capRect.left - 14 &&
          px <= capRect.right + 14 &&
          py >= capRect.top - 14 &&
          py <= capRect.bottom + 14
        ) {
          const { heights, cooldowns } = state;
          const u = Math.max(0, Math.min(1, (px - capRect.left) / capRect.width));
          const centerCol = u * (COLS - 1);
          const wipeRadiusPx = 30;
          const radCols = Math.max(
            2.4,
            (wipeRadiusPx / capRect.width) * (COLS - 1)
          );

          for (let c = 0; c < COLS; c++) {
            const dist = Math.abs(c - centerCol);
            if (dist <= radCols) {
              const weight = 0.5 * (1 + Math.cos((Math.PI * dist) / radCols));
              const prev = heights[c];
              if (prev > 0) {
                const next = Math.max(0, prev - dtStep * 2.4 * weight);
                if (prev - next > 0.0005) {
                  heights[c] = next;
                  cooldowns[c] = 2.6;
                  state.dirty = true;

                  if (Math.random() < 0.12 * weight) {
                    sparks.push({
                      x: px + (Math.random() - 0.5) * 18,
                      y: capRect.top + capRect.height * 0.45,
                      vx: (Math.random() - 0.5) * 44,
                      vy: 14 + Math.random() * 28,
                      life: 0,
                      maxLife: 0.45,
                      r: 1.3 + Math.random() * 1.2,
                    });
                  }
                }
              } else {
                cooldowns[c] = 2.6;
              }
            }
          }
        }
      }
    };

    let mouseX = -9999;
    let mouseY = -9999;
    let touchX = -9999;
    let touchY = -9999;
    let isTouchActive = false;
    let lastTouchTime = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const t = e.touches[0];
      touchX = t.clientX;
      touchY = t.clientY;
      isTouchActive = true;
      lastTouchTime = performance.now();
      refreshVisibleRects();
      applyBrushAt(touchX, touchY, 0.045);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const t = e.touches[0];
      const now = performance.now();
      const dtTouch = Math.min(0.06, Math.max(0.016, (now - lastTouchTime) / 1000));
      lastTouchTime = now;
      touchX = t.clientX;
      touchY = t.clientY;
      isTouchActive = true;
      refreshVisibleRects();
      applyBrushAt(touchX, touchY, dtTouch);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchX = e.touches[0].clientX;
        touchY = e.touches[0].clientY;
        return;
      }
      isTouchActive = false;
      touchX = -9999;
      touchY = -9999;
    };

    let lastScrollRefresh = performance.now();
    const onScroll = () => {
      const now = performance.now();
      if (now - lastScrollRefresh > 80) {
        lastScrollRefresh = now;
        refreshVisibleRects();
      }
    };

    const onResize = () => {
      resize();
      const desired = getTargetFlakeCount(width);
      if (flakes.length > desired) {
        flakes.length = desired;
      } else {
        while (flakes.length < desired) {
          flakes.push(makeFlake(true));
        }
      }
      refreshVisibleRects();
    };

    // Conversion-moment suppression signals: ContactForm focus/submitting + Cal modal open
    let isSuppressed = isContactFormEngaged() || isCalModalOpen();
    let fadeAlpha = isSuppressed ? 0 : 1;
    canvas.style.opacity = fadeAlpha.toFixed(3);
    let clearedWhenHidden = fadeAlpha === 0;

    const updateSuppressionState = () => {
      isSuppressed = isContactFormEngaged() || isCalModalOpen();
    };

    const onFocusChange = () => {
      window.requestAnimationFrame(updateSuppressionState);
    };

    const onCalCloseEvent = () => {
      window.requestAnimationFrame(updateSuppressionState);
    };

    const BLIZZARD_COOLDOWN_MS = 20_000;
    let blizzardElapsed = -1;
    let lastBlizzardAt = -BLIZZARD_COOLDOWN_MS;

    const onBlizzard = () => {
      if (!snowEnabled || reducedMotionQuery.matches) return;
      const now = performance.now();
      if (now - lastBlizzardAt < BLIZZARD_COOLDOWN_MS) return;
      lastBlizzardAt = now;
      blizzardElapsed = 0;
    };

    let footerFillRemaining = 0;
    const onFooterSnowFill = () => {
      if (!snowEnabled || reducedMotionQuery.matches) return;
      footerFillRemaining = 1.6;
    };

    const onSparkBurst = (event: Event) => {
      if (!snowEnabled || reducedMotionQuery.matches) return;
      const detail = (
        event as CustomEvent<{ x?: number; y?: number; width?: number }>
      ).detail;
      const originX = typeof detail?.x === 'number' ? detail.x : width * 0.5;
      const originY = typeof detail?.y === 'number' ? detail.y : height * 0.5;
      const spreadW = typeof detail?.width === 'number' ? detail.width : 180;

      // Form is transitioning to success panel — lift suppression cleanly so the burst renders
      isSuppressed = false;
      if (fadeAlpha < 0.45) {
        fadeAlpha = 0.45;
        canvas.style.opacity = fadeAlpha.toFixed(3);
      }

      const burstCount = 24;
      for (let i = 0; i < burstCount; i++) {
        const angle = -Math.PI + (i / (burstCount - 1)) * Math.PI;
        const speed = 42 + Math.random() * 88;
        sparks.push({
          x: originX + (Math.random() - 0.5) * Math.min(spreadW * 0.7, 160),
          y: originY + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 24,
          vy: Math.sin(angle) * speed - 18,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
          r: 1.5 + Math.random() * 1.4,
        });
      }
      window.requestAnimationFrame(updateSuppressionState);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('focusin', onFocusChange, { passive: true });
    document.addEventListener('focusout', onFocusChange, { passive: true });
    window.addEventListener('CAL::__closeIframe', onCalCloseEvent);
    window.addEventListener('glad-snow-spark-burst', onSparkBurst);
    window.addEventListener('glad-snow-blizzard', onBlizzard);
    window.addEventListener('glad-footer-snow-fill', onFooterSnowFill);

    let mutTimer: number | null = null;
    const observer = new MutationObserver((mutations) => {
      let checkSuppression = false;
      let checkCollectors = false;

      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'attributes') {
          checkSuppression = true;
        } else if (m.type === 'childList') {
          checkSuppression = true;
          checkCollectors = true;
        }
      }

      if (checkSuppression) {
        updateSuppressionState();
      }
      if (checkCollectors && mutTimer === null) {
        mutTimer = window.setTimeout(() => {
          mutTimer = null;
          discoverCollectors();
        }, 120);
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['state', 'style', 'disabled'],
    });

    const drawCrystal = (
      x: number,
      y: number,
      r: number,
      rot: number,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = palette.snow;
      ctx.shadowColor = `rgba(${palette.contourRgb}, 0.55)`;
      ctx.shadowBlur = 3;
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        ctx.beginPath();
        ctx.moveTo(-dx, -dy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      ctx.restore();
    };

    let lastTime = performance.now();
    let elapsed = 0;
    let prevScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    let easedScrollWind = 0;
    let isTickAttached = false;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // 300ms smooth fade to 0 during ContactForm focus/submit or Cal.com modal open
      const targetFade = isSuppressed ? 0 : 1;
      if (fadeAlpha !== targetFade) {
        const fadeStep = dt / 0.3;
        if (fadeAlpha < targetFade) {
          fadeAlpha = Math.min(targetFade, fadeAlpha + fadeStep);
        } else {
          fadeAlpha = Math.max(targetFade, fadeAlpha - fadeStep);
        }
        canvas.style.opacity = fadeAlpha.toFixed(3);
      }

      if (fadeAlpha <= 0.001 && isSuppressed) {
        if (!clearedWhenHidden) {
          ctx.clearRect(0, 0, width, height);
          clearedWhenHidden = true;
        }
        return;
      }
      clearedWhenHidden = false;

      // Scroll-velocity gust (Lenis velocity or native scroll delta fallback)
      const currentScrollY =
        window.scrollY || document.documentElement.scrollTop || 0;
      const scrollDelta = currentScrollY - prevScrollY;
      prevScrollY = currentScrollY;

      const lenis = (
        window as unknown as {
          lenis?: { velocity?: number };
        }
      ).lenis;
      const lenisVel =
        lenis && typeof lenis.velocity === 'number' ? lenis.velocity : 0;
      const rawScrollSignal =
        Math.abs(lenisVel) > 0.08
          ? lenisVel * 3.8
          : dt > 0
            ? (scrollDelta / dt) * 0.06
            : 0;
      const targetScrollWind = Math.max(-90, Math.min(90, rawScrollSignal));
      const smoothing =
        Math.abs(targetScrollWind) > Math.abs(easedScrollWind)
          ? 1 - Math.exp(-9 * dt)
          : 1 - Math.exp(-3.4 * dt);
      easedScrollWind += (targetScrollWind - easedScrollWind) * smoothing;
      if (Math.abs(easedScrollWind) < 0.05 && Math.abs(targetScrollWind) < 0.05) {
        easedScrollWind = 0;
      }

      ctx.clearRect(0, 0, width, height);

      // Blizzard envelope (4s: 0.6s ramp up, 2.0s peak, 1.4s smooth ease back to normal)
      let blizzardStrength = 0;
      if (blizzardElapsed >= 0) {
        blizzardElapsed += dt;
        if (blizzardElapsed >= 4.0) {
          blizzardElapsed = -1;
        } else if (blizzardElapsed < 0.6) {
          const t = blizzardElapsed / 0.6;
          blizzardStrength = 1 - (1 - t) * (1 - t);
        } else if (blizzardElapsed <= 2.6) {
          blizzardStrength = 1;
        } else {
          const t = (4.0 - blizzardElapsed) / 1.4;
          blizzardStrength = t * t * (3 - 2 * t);
        }
      }

      const baseFlakeCount = getTargetFlakeCount(width);
      const peakFlakeCount = Math.min(340, Math.round(baseFlakeCount * 2.6));
      const desiredFlakeCount = Math.round(
        baseFlakeCount + (peakFlakeCount - baseFlakeCount) * blizzardStrength
      );
      if (flakes.length < desiredFlakeCount) {
        const toAdd = Math.min(8, desiredFlakeCount - flakes.length);
        for (let a = 0; a < toAdd; a++) {
          flakes.push(makeFlake(false));
        }
      }

      // 1a. Gradual slow snow buildup across collectors (plus blizzard fill to 1.0 on visible caps)
      for (let i = 0; i < allCapCanvases.length; i++) {
        const state = capStates.get(allCapCanvases[i]);
        if (!state) continue;
        const { heights, cooldowns } = state;
        let ambientAdded = 0;
        for (let c = 0; c < COLS; c++) {
          if (cooldowns[c] > 0) {
            cooldowns[c] = Math.max(0, cooldowns[c] - dt);
          } else if (heights[c] < 1) {
            const delta = dt * 0.028;
            heights[c] = Math.min(1, heights[c] + delta);
            ambientAdded += delta;
          }
        }
        if (ambientAdded > 0) {
          state.accSinceDraw += ambientAdded / COLS;
        }
      }

      if (blizzardStrength > 0) {
        for (let t = 0; t < targets.length; t++) {
          const capCanvas = targets[t].capCanvas;
          if (!capCanvas) continue;
          const state = capStates.get(capCanvas);
          if (!state) continue;
          let changed = false;
          for (let c = 0; c < COLS; c++) {
            state.cooldowns[c] = 0;
            if (state.heights[c] < 1) {
              state.heights[c] = Math.min(
                1,
                state.heights[c] + dt * (0.65 + 0.75 * blizzardStrength)
              );
              changed = true;
            }
          }
          if (changed) {
            state.dirty = true;
          }
        }
      }

      if (footerFillRemaining > 0) {
        footerFillRemaining = Math.max(0, footerFillRemaining - dt);
        const footerCanvas = document.querySelector<HTMLCanvasElement>(
          '#footer-watermark-collector [data-snow-canvas]'
        );
        if (footerCanvas) {
          let state = capStates.get(footerCanvas);
          if (!state) {
            const seed = Number(footerCanvas.dataset.snowSeed || '0');
            state = createCapState(seed, 0.35);
            capStates.set(footerCanvas, state);
          }
          let changed = false;
          for (let c = 0; c < COLS; c++) {
            state.cooldowns[c] = 0;
            if (state.heights[c] < 1) {
              state.heights[c] = Math.min(1, state.heights[c] + dt * 0.75);
              changed = true;
            }
          }
          if (changed) {
            state.dirty = true;
          }
        }
      }

      // 1b. Localized hover & touch wiping
      if (mouseX > -9000) {
        applyBrushAt(mouseX, mouseY, dt);
      }
      if (isTouchActive && touchX > -9000) {
        applyBrushAt(touchX, touchY, dt);
      }

      // 2. Update & draw falling snowflakes + localized landings
      const blizzardSpeedMult = 1 + blizzardStrength * 1.15;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        const prevY = f.y;

        f.y += f.speedY * blizzardSpeedMult * dt;
        const baseWind = Math.sin(elapsed * f.driftFreq + f.phase) * f.driftAmp;
        const scrollGust = easedScrollWind * (0.45 + 0.55 * f.depth);
        const blizzardGust =
          blizzardStrength *
          (185 + Math.sin(elapsed * 2.8) * 35) *
          (0.6 + 0.55 * f.depth);
        f.x += (baseWind + scrollGust + blizzardGust) * dt;
        f.rot += f.rotSpeed * dt;

        const dxMouse = f.x - mouseX;
        const dyMouse = f.y - mouseY;
        const distSq = dxMouse * dxMouse + dyMouse * dyMouse;
        if (distSq < 7200 && distSq > 1) {
          const dist = Math.sqrt(distSq);
          f.x += (dxMouse / dist) * (1 - dist / 85) * 42 * dt;
        }

        if (f.x < -12) f.x = width + 12;
        if (f.x > width + 12) f.x = -12;

        let landed = false;
        for (let t = 0; t < targets.length; t++) {
          const { rect, capCanvas, capRect, isFixedNav } = targets[t];
          if (!isFixedNav && rect.top < 78) continue;

          const hitRect = capRect || rect;
          if (
            prevY <= hitRect.top + 4 &&
            f.y >= hitRect.top - 2 &&
            f.x >= hitRect.left + 6 &&
            f.x <= hitRect.right - 6
          ) {
            if (Math.random() < 0.55) {
              if (capCanvas) {
                const state = capStates.get(capCanvas);
                if (state && hitRect.width > 0) {
                  const u = Math.max(
                    0,
                    Math.min(0.999, (f.x - hitRect.left) / hitRect.width)
                  );
                  const col = Math.floor(u * COLS);
                  for (
                    let k = Math.max(0, col - 1);
                    k <= Math.min(COLS - 1, col + 1);
                    k++
                  ) {
                    if (state.cooldowns[k] <= 0) {
                      const boost = k === col ? 0.04 : 0.02;
                      state.heights[k] = Math.min(1, state.heights[k] + boost);
                    }
                  }
                  state.dirty = true;
                }
              }

              for (let s = 0; s < 2; s++) {
                sparks.push({
                  x: f.x,
                  y: hitRect.top,
                  vx: (Math.random() - 0.5) * 28,
                  vy: -8 - Math.random() * 14,
                  life: 0,
                  maxLife: 0.42,
                  r: 1.2 + Math.random() * 1.1,
                });
              }

              if (flakes.length > desiredFlakeCount) {
                flakes.splice(i, 1);
              } else {
                Object.assign(f, makeFlake(false));
              }
              landed = true;
              break;
            }
          }
        }

        if (landed) continue;

        if (f.y > height + 14) {
          if (flakes.length > desiredFlakeCount) {
            flakes.splice(i, 1);
            continue;
          }
          Object.assign(f, makeFlake(false));
        }

        if (f.isCrystal) {
          drawCrystal(f.x, f.y, f.r, f.rot, f.opacity);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r + 0.9, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.contourRgb}, ${(f.opacity * 0.34).toFixed(3)})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.snowRgb}, ${f.opacity.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 3. Draw settle & brushed-snow sparks
      if (sparks.length > 0) {
        ctx.save();
        ctx.shadowColor = `rgba(${palette.contourRgb}, 0.55)`;
        ctx.shadowBlur = 3;
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.life += dt;
          if (s.life >= s.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vy += 45 * dt;
          const alpha = (1 - s.life / s.maxLife) * 0.85;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.frostSoftRgb}, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Redraw changed SnowCaps (immediate for dirty hover/hit, spread ambient draws across frames)
      let ambientDrawsThisFrame = 0;
      for (let i = 0; i < targets.length; i++) {
        const { capCanvas, capPos } = targets[i];
        if (!capCanvas) continue;
        const state = capStates.get(capCanvas);
        if (!state) continue;
        if (state.dirty) {
          drawCapCanvas(capCanvas, state, capPos, dpr, palette);
        } else if (state.accSinceDraw >= 0.018 && ambientDrawsThisFrame < 3) {
          drawCapCanvas(capCanvas, state, capPos, dpr, palette);
          ambientDrawsThisFrame++;
        }
      }
    };

    const attachTick = () => {
      if (isTickAttached) return;
      lastTime = performance.now();
      prevScrollY = window.scrollY || document.documentElement.scrollTop || 0;
      gsap.ticker.add(tick);
      isTickAttached = true;
    };

    const detachTick = () => {
      if (!isTickAttached) return;
      gsap.ticker.remove(tick);
      isTickAttached = false;
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        detachTick();
      } else {
        attachTick();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    if (document.visibilityState === 'visible') {
      attachTick();
    }

    return () => {
      detachTick();
      window.cancelAnimationFrame(initRaf);
      if (mutTimer !== null) window.clearTimeout(mutTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
      window.removeEventListener('CAL::__closeIframe', onCalCloseEvent);
      window.removeEventListener('glad-snow-spark-burst', onSparkBurst);
      window.removeEventListener('glad-snow-blizzard', onBlizzard);
      window.removeEventListener('glad-footer-snow-fill', onFooterSnowFill);
      io.disconnect();
      observer.disconnect();
    };
  }, [isFestive, snowEnabled]);

  if (!isFestive) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[60] pointer-events-none"
    />
  );
}
