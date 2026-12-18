'use client';

import { useSyncExternalStore } from 'react';

export type FestiveMode = 'on' | 'off' | 'auto';

const SNOW_STORAGE_KEY = 'glad-snow-enabled';
const NY_ROLL_STORAGE_KEY = 'glad-ny-2027-roll-played';
const BASELINE_BUILD_YEAR = 2026;

export function getDevYearOverride(): number | null {
  if (
    process.env.NODE_ENV !== 'development' ||
    typeof window === 'undefined'
  ) {
    return null;
  }
  try {
    const raw = new URLSearchParams(window.location.search).get('year');
    if (raw && /^\d{4}$/.test(raw.trim())) {
      const parsed = Number(raw.trim());
      if (parsed >= 2000 && parsed <= 2100) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed URL search params
  }
  return null;
}

export function getDevDateOverride(): Date | null {
  if (
    process.env.NODE_ENV !== 'development' ||
    typeof window === 'undefined'
  ) {
    return null;
  }
  try {
    const raw = new URLSearchParams(window.location.search).get('date');
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      const [y, m, d] = raw.trim().split('-').map(Number);
      const parsed = new Date(y, m - 1, d, 12, 0, 0);
      if (
        parsed.getFullYear() === y &&
        parsed.getMonth() === m - 1 &&
        parsed.getDate() === d
      ) {
        return parsed;
      }
    }
  } catch {
    // Ignore malformed URL search params
  }
  return null;
}

export function getEffectiveVisitorDate(): Date {
  const devDate = getDevDateOverride();
  if (devDate !== null) {
    return devDate;
  }
  const devYear = getDevYearOverride();
  if (devYear !== null) {
    return new Date(devYear, 0, 1, 12, 0, 0);
  }
  return new Date();
}

export function getFestiveMode(): FestiveMode {
  const raw = (process.env.NEXT_PUBLIC_FESTIVE ?? 'auto').trim().toLowerCase();
  if (raw === 'on' || raw === 'off' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

/**
 * Active from 1 December through 5 January inclusive, in the visitor's local time.
 */
export function isFestiveDate(date: Date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 5);
}

export function isFestiveActive(date?: Date): boolean {
  const mode = getFestiveMode();
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return isFestiveDate(date ?? getEffectiveVisitorDate());
}

export type FestiveSubtitleInfo =
  | { kind: 'default' }
  | { kind: 'countdown'; days: number; targetYear: number }
  | { kind: 'last-day'; year: number };

export function getFestiveSubtitleInfo(
  date: Date = getEffectiveVisitorDate()
): FestiveSubtitleInfo {
  const month = date.getMonth();
  const day = date.getDate();
  const year = date.getFullYear();

  if (month === 11 && day >= 26 && day <= 30) {
    // Calendar days remaining until Jan 1 of next year (Dec 26 -> 6 ... Dec 30 -> 2)
    return { kind: 'countdown', days: 32 - day, targetYear: year + 1 };
  }
  if (month === 11 && day === 31) {
    return { kind: 'last-day', year };
  }
  return { kind: 'default' };
}

function getVisitorYearClientSnapshot(): number {
  const devDate = getDevDateOverride();
  if (devDate !== null) return devDate.getFullYear();
  const devYear = getDevYearOverride();
  if (devYear !== null) return devYear;
  return new Date().getFullYear();
}

function getVisitorYearServerSnapshot(): number {
  return BASELINE_BUILD_YEAR;
}

const SERVER_DEFAULT_SUBTITLE: FestiveSubtitleInfo = { kind: 'default' };

function getFestiveSubtitleClientSnapshot(): FestiveSubtitleInfo {
  return getFestiveSubtitleInfo();
}

function getFestiveSubtitleServerSnapshot(): FestiveSubtitleInfo {
  return SERVER_DEFAULT_SUBTITLE;
}

const cachedSubtitles = new Map<string, FestiveSubtitleInfo>();
function getStableFestiveSubtitleClientSnapshot(): FestiveSubtitleInfo {
  const next = getFestiveSubtitleClientSnapshot();
  const key =
    next.kind === 'countdown'
      ? `c-${next.days}-${next.targetYear}`
      : next.kind === 'last-day'
        ? `l-${next.year}`
        : 'd';
  const existing = cachedSubtitles.get(key);
  if (existing) return existing;
  cachedSubtitles.set(key, next);
  return next;
}

/**
 * Hydration-safe festive Nav subtitle metadata (counts down Dec 26-30, "Last day of 2026" on Dec 31).
 */
export function useFestiveSubtitle(): FestiveSubtitleInfo {
  return useSyncExternalStore(
    subscribeFestive,
    getStableFestiveSubtitleClientSnapshot,
    getFestiveSubtitleServerSnapshot
  );
}

/**
 * Hydration-safe current year in visitor's local time (plus dev ?year=XXXX override).
 * Permanently active regardless of festive switch.
 */
export function useVisitorYear(): number {
  return useSyncExternalStore(
    subscribeFestive,
    getVisitorYearClientSnapshot,
    getVisitorYearServerSnapshot
  );
}

function getNewYearRollPendingClientSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  if (getVisitorYearClientSnapshot() < 2027 || !isFestiveActive()) {
    return false;
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  try {
    return window.localStorage.getItem(NY_ROLL_STORAGE_KEY) !== 'true';
  } catch {
    return false;
  }
}

function getNewYearRollPendingServerSnapshot(): boolean {
  return false;
}

export function useNewYear2027RollPending(): boolean {
  return useSyncExternalStore(
    subscribeFestive,
    getNewYearRollPendingClientSnapshot,
    getNewYearRollPendingServerSnapshot
  );
}

export function markNewYear2027RollPlayed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NY_ROLL_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

const festiveListeners = new Set<() => void>();

function subscribeFestive(callback: () => void): () => void {
  festiveListeners.add(callback);

  if (typeof window === 'undefined') {
    return () => {
      festiveListeners.delete(callback);
    };
  }

  // Re-evaluate shortly after local midnight in case a tab stays open across boundary dates or New Year's Eve.
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    1
  );
  const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
  const timer = window.setTimeout(() => {
    festiveListeners.forEach((listener) => listener());
  }, msUntilMidnight);

  return () => {
    window.clearTimeout(timer);
    festiveListeners.delete(callback);
  };
}

function getFestiveClientSnapshot(): boolean {
  return isFestiveActive();
}

function getFestiveServerSnapshot(): boolean {
  // Static build time has no visitor clock; only 'on' can safely render during SSR.
  return getFestiveMode() === 'on';
}

export function isTwelveDaysDate(date: Date = new Date()): boolean {
  return getTwelveDaysIndex(date) !== null;
}

/**
 * Returns 0..11 for 25 December through 5 January inclusive in visitor local time, else null.
 */
export function getTwelveDaysIndex(date: Date = new Date()): number | null {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 25 && day <= 31) {
    return day - 25;
  }
  if (month === 0 && day >= 1 && day <= 5) {
    return 7 + (day - 1);
  }
  return null;
}

function getTwelveDaysClientSnapshot(): number | null {
  if (getFestiveMode() === 'off') return null;
  return getTwelveDaysIndex(getEffectiveVisitorDate());
}

function getTwelveDaysServerSnapshot(): number | null {
  return null;
}

/**
 * Client-side after mount only: returns current 0..11 day index between Dec 25 and Jan 5, or null outside.
 */
export function useTwelveDaysIndex(): number | null {
  return useSyncExternalStore(
    subscribeFestive,
    getTwelveDaysClientSnapshot,
    getTwelveDaysServerSnapshot
  );
}

/**
 * Hydration-safe festive switch.
 * In "auto", SSR & initial hydration evaluate to false and resolve synchronously
 * on the client right after hydration, avoiding both hydration mismatches and
 * decorations flashing in then out outside Dec 1 - Jan 5.
 */
export function useFestive(): boolean {
  return useSyncExternalStore(
    subscribeFestive,
    getFestiveClientSnapshot,
    getFestiveServerSnapshot
  );
}

function readStoredSnowPreference(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(SNOW_STORAGE_KEY);
    if (val === 'on') return true;
    if (val === 'off') return false;
    return null;
  } catch {
    return null;
  }
}

export function getSnowEnabledSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const stored = readStoredSnowPreference();
  if (stored !== null) return stored;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getSnowServerSnapshot(): boolean {
  return false;
}

const snowListeners = new Set<() => void>();

export function setSnowEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SNOW_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  snowListeners.forEach((listener) => listener());
}

function subscribeSnow(callback: () => void): () => void {
  snowListeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      snowListeners.delete(callback);
    };
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === SNOW_STORAGE_KEY || e.key === null) {
      callback();
    }
  };

  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onMotionChange = () => {
    if (readStoredSnowPreference() === null) {
      callback();
    }
  };

  window.addEventListener('storage', onStorage);
  mediaQuery.addEventListener('change', onMotionChange);

  return () => {
    snowListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
    mediaQuery.removeEventListener('change', onMotionChange);
  };
}

export function useSnowEnabled(): boolean {
  return useSyncExternalStore(
    subscribeSnow,
    getSnowEnabledSnapshot,
    getSnowServerSnapshot
  );
}
