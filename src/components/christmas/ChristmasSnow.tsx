'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

interface Flake {
  x: number;
  y: number;
  r: number;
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

type CapPosition = 'ledge' | 'inside' | 'rail';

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

const COLS = 64;

function createCapState(seed: number, initialLevel: number): CapState {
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
    wave[i] = Math.max(0.32, rawWave * (0.35 + 0.65 * edgeFade));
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
  dpr: number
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

  // Check if completely empty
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
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.55, '#ECF4FD');
  grad.addColorStop(1, '#C5DCF2');

  cctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
  cctx.shadowBlur = 5;
  cctx.shadowOffsetY = 2;

  if (pos === 'ledge') {
    const baseline = cssH * 0.64;
    const maxUp = cssH * 0.60;
    const maxDown = cssH * 0.32;

    cctx.beginPath();
    // Top snow mound contour (left -> right)
    for (let i = 0; i < COLS; i++) {
      const x = (i / (COLS - 1)) * cssW;
      const y = baseline - heights[i] * wave[i] * maxUp;
      if (i === 0) {
        cctx.moveTo(x, y);
      } else {
        const prevX = ((i - 1) / (COLS - 1)) * cssW;
        const prevY = baseline - heights[i - 1] * wave[i - 1] * maxUp;
        cctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
      }
    }
    cctx.lineTo(cssW, baseline - heights[COLS - 1] * wave[COLS - 1] * maxUp);

    // Bottom overhanging lip contour (right -> left)
    for (let i = COLS - 1; i >= 0; i--) {
      const x = (i / (COLS - 1)) * cssW;
      const y = baseline + heights[i] * lipWave[i] * maxDown;
      if (i === COLS - 1) {
        cctx.lineTo(x, y);
      } else {
        const nextX = ((i + 1) / (COLS - 1)) * cssW;
        const nextY = baseline + heights[i + 1] * lipWave[i + 1] * maxDown;
        cctx.quadraticCurveTo(nextX, nextY, (nextX + x) * 0.5, (nextY + y) * 0.5);
      }
    }
    cctx.closePath();

    cctx.fillStyle = grad;
    cctx.fill();

    cctx.shadowColor = 'transparent';
    cctx.strokeStyle = 'rgba(116, 154, 194, 0.72)';
    cctx.lineWidth = 1.05;
    cctx.stroke();
  } else {
    // 'inside' and 'rail': top edge sits at y = 0, drift hangs down smoothly
    const maxDepth = cssH * 0.9;

    // Draw contiguous non-zero spans so cleaned spots leave zero border line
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
            cctx.quadraticCurveTo(nextX, nextY, (nextX + x) * 0.5, (nextY + y) * 0.5);
          }
        }
        cctx.closePath();

        cctx.fillStyle = grad;
        cctx.fill();

        // Crisp ice rim along the bottom edge of the span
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
            cctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
          }
        }
        cctx.strokeStyle = 'rgba(116, 154, 194, 0.72)';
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

  // Re-discover snow-collecting elements whenever route changes
  useEffect(() => {
    const timer = setTimeout(() => {
      refreshTargetsRef.current?.();
    }, 120);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (prefersReducedMotion) {
      document
        .querySelectorAll<HTMLCanvasElement>('[data-snow-canvas]')
        .forEach((capCanvas) => {
          const pos = (capCanvas.dataset.snowCanvas as CapPosition) || 'inside';
          const seed = Number(capCanvas.dataset.snowSeed || '0');
          const state = createCapState(seed, 0.75);
          drawCapCanvas(capCanvas, state, pos, dpr);
        });
      return;
    }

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

    const makeFlake = (randomY = false): Flake => {
      const depth = Math.random();
      const isCrystal = depth > 0.84 && Math.random() > 0.35;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10 - Math.random() * 40,
        r: isCrystal ? 4.2 + depth * 2.2 : 1.5 + depth * 2.7,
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

    const targetCount = Math.min(130, Math.max(58, Math.floor(width / 12)));
    const flakes: Flake[] = Array.from({ length: targetCount }, () =>
      makeFlake(true)
    );
    const sparks: SettleSpark[] = [];

    const capStates = new WeakMap<HTMLCanvasElement, CapState>();
    let allCapCanvases: { canvas: HTMLCanvasElement; pos: CapPosition }[] = [];
    let targets: CollectorTarget[] = [];

    const collectVisibleTargets = () => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-snow-collect]');
      const nextAll: { canvas: HTMLCanvasElement; pos: CapPosition }[] = [];
      const nextVisible: CollectorTarget[] = [];

      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        const capCanvas = el.querySelector<HTMLCanvasElement>('[data-snow-canvas]');
        let capPos: CapPosition = 'inside';
        let capSeed = 0;

        if (capCanvas) {
          capPos = (capCanvas.dataset.snowCanvas as CapPosition) || 'inside';
          capSeed = Number(capCanvas.dataset.snowSeed || '0');
          if (!capStates.has(capCanvas)) {
            capStates.set(capCanvas, createCapState(capSeed, 0.35));
          }
          nextAll.push({ canvas: capCanvas, pos: capPos });
        }

        const rect = el.getBoundingClientRect();
        if (
          rect.width > 12 &&
          rect.height > 8 &&
          rect.bottom > -24 &&
          rect.top < height + 24
        ) {
          const capRect = capCanvas ? capCanvas.getBoundingClientRect() : null;
          nextVisible.push({
            el,
            rect,
            capCanvas,
            capRect,
            capPos,
            capSeed,
            isFixedNav: el.dataset.snowCollect === 'fixed',
          });
        }
      }

      allCapCanvases = nextAll;
      targets = nextVisible;
    };

    refreshTargetsRef.current = collectVisibleTargets;
    collectVisibleTargets();

    let mouseX = -9999;
    let mouseY = -9999;
    const onPointerMove = (e: PointerEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    let lastTargetRefresh = performance.now();
    const onScrollOrResize = () => {
      if (performance.now() - lastTargetRefresh > 80) {
        lastTargetRefresh = performance.now();
        collectVisibleTargets();
      }
    };

    const onResize = () => {
      resize();
      collectVisibleTargets();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    const observer = new MutationObserver(() => {
      lastTargetRefresh = performance.now();
      collectVisibleTargets();
    });
    observer.observe(document.body, { childList: true, subtree: true });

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
      ctx.strokeStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(130, 165, 204, 0.55)';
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

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (now - lastTargetRefresh > 160) {
        lastTargetRefresh = now;
        collectVisibleTargets();
      }

      ctx.clearRect(0, 0, width, height);

      // 1a. Gradual slow snow buildup across ALL collectors on the page
      for (let i = 0; i < allCapCanvases.length; i++) {
        const state = capStates.get(allCapCanvases[i].canvas);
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

      // 1b. Localized hover cleaning ONLY at the exact point where pointer hovers over visible snow
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const { capCanvas, capRect, rect, isFixedNav } = target;
        if (!capCanvas || !capRect) continue;
        const state = capStates.get(capCanvas);
        if (!state) continue;

        const { heights, cooldowns } = state;

        const canHover = isFixedNav || rect.top >= 76;
        if (
          canHover &&
          capRect.width > 0 &&
          mouseX >= capRect.left - 10 &&
          mouseX <= capRect.right + 10 &&
          mouseY >= capRect.top - 14 &&
          mouseY <= capRect.bottom + 16
        ) {
          const u = Math.max(0, Math.min(1, (mouseX - capRect.left) / capRect.width));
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
                const next = Math.max(0, prev - dt * 2.4 * weight);
                if (prev - next > 0.0005) {
                  heights[c] = next;
                  cooldowns[c] = 2.6;
                  state.dirty = true;

                  if (Math.random() < 0.12 * weight) {
                    sparks.push({
                      x: mouseX + (Math.random() - 0.5) * 18,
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

      // 2. Update & draw falling snowflakes + localized landings on SnowCaps
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const prevY = f.y;

        f.y += f.speedY * dt;
        f.x += Math.sin(elapsed * f.driftFreq + f.phase) * f.driftAmp * dt;
        f.rot += f.rotSpeed * dt;

        // Subtle pointer breeze
        const dxMouse = f.x - mouseX;
        const dyMouse = f.y - mouseY;
        const distSq = dxMouse * dxMouse + dyMouse * dyMouse;
        if (distSq < 7200 && distSq > 1) {
          const dist = Math.sqrt(distSq);
          f.x += (dxMouse / dist) * (1 - dist / 85) * 42 * dt;
        }

        if (f.x < -12) f.x = width + 12;
        if (f.x > width + 12) f.x = -12;

        // Check localized flake landing on top of visible targets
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
                  for (let k = Math.max(0, col - 1); k <= Math.min(COLS - 1, col + 1); k++) {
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

              Object.assign(f, makeFlake(false));
              landed = true;
              break;
            }
          }
        }

        if (landed) continue;

        if (f.y > height + 14) {
          Object.assign(f, makeFlake(false));
        }

        if (f.isCrystal) {
          drawCrystal(f.x, f.y, f.r, f.rot, f.opacity);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r + 0.9, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(148, 178, 209, ${(f.opacity * 0.34).toFixed(3)})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 3. Draw settle & brushed-snow sparks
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
        const alpha = (1 - s.life / s.maxLife) * 0.78;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(240, 247, 255, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // 4. Redraw any SnowCap canvas whose heightmap changed visibly
      for (let i = 0; i < targets.length; i++) {
        const { capCanvas, capPos } = targets[i];
        if (!capCanvas) continue;
        const state = capStates.get(capCanvas);
        if (!state) continue;
        if (state.dirty || state.accSinceDraw >= 0.008) {
          drawCapCanvas(capCanvas, state, capPos, dpr);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onResize);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[60] pointer-events-none"
    />
  );
}
