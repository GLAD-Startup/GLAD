'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Lock,
  MessageSquareQuote,
  X,
} from 'lucide-react';
import SnowCap from '@/components/christmas/SnowCap';
import { HollySprig, SnowflakeMark } from '@/components/christmas/ChristmasElements';
import { useTwelveDaysIndex } from '@/lib/festive';
import { twelveDaysItems, type TwelveDaysKind } from '@/data/twelve-days';

const KIND_LABELS: Record<TwelveDaysKind, string> = {
  insight: 'Insight',
  'case-study': 'Case Study',
  'founder-note': "Founder's Note",
};

function KindIcon({ kind, className }: { kind: TwelveDaysKind; className?: string }) {
  if (kind === 'insight') return <BookOpen className={className} aria-hidden="true" />;
  if (kind === 'case-study') return <Briefcase className={className} aria-hidden="true" />;
  return <MessageSquareQuote className={className} aria-hidden="true" />;
}

export default function TwelveDaysStrip({
  placement = 'footer',
}: {
  placement?: 'hero' | 'footer';
}) {
  const activeIdx = useTwelveDaysIndex();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  useEffect(() => {
    if (openIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenIndex(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openIndex]);

  // Visible strictly from 25 December to 5 January inclusive in visitor local time
  if (activeIdx === null) {
    return null;
  }

  const effectiveOpenIndex =
    openIndex !== null && openIndex <= activeIdx ? openIndex : null;
  const openItem =
    effectiveOpenIndex !== null ? twelveDaysItems[effectiveOpenIndex] : null;
  const unlockedCount = activeIdx + 1;

  return (
    <>
      <section
        id="twelve-days-of-glad"
        aria-label="Twelve days of GLAD"
        className={clsx(
          'relative w-full bg-bg select-none px-[20px] md:px-[28px] xl:px-[40px]',
          placement === 'hero'
            ? 'pt-[16px] pb-[44px] xl:pt-[12px] xl:pb-[56px]'
            : 'pt-[8px] pb-[40px] xl:pb-[54px]'
        )}
      >
        <div className="w-full border border-line-solid rounded-[14px] bg-surface/60 px-4 py-4 sm:px-6 sm:py-5">
          {/* Compact Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-line">
            <div className="flex items-center gap-2.5 flex-wrap">
              <HollySprig className="w-[20px] h-[14px] shrink-0" />
              <h2 className="t-title-lg text-fg tracking-tight">
                Twelve days of GLAD
              </h2>
              <span className="t-eyebrow text-accent uppercase px-2 py-0.5 rounded-full bg-bg border border-line-solid">
                Day {unlockedCount} of 12
              </span>
            </div>
            <p className="t-body-sm text-fg-muted">
              {unlockedCount < 12
                ? 'Open unlocked days · brush snow off future tiles to peek ahead'
                : 'All twelve days unlocked · Dec 25 – Jan 5'}
            </p>
          </div>

          {/* 12 Snow-Capped Tiles Strip */}
          <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-2.5 sm:gap-3">
            {twelveDaysItems.map((item, idx) => {
              const isUnlocked = idx <= activeIdx;
              const isCurrent = idx === activeIdx;
              const isSelected = effectiveOpenIndex === idx;
              const seed = (idx % 3) as 0 | 1 | 2;
              const dayStr = String(item.dayNumber).padStart(2, '0');

              if (!isUnlocked) {
                return (
                  <div
                    key={item.dateIso}
                    data-snow-collect
                    data-twelve-day={item.dayNumber}
                    data-twelve-locked="true"
                    tabIndex={0}
                    aria-disabled="true"
                    aria-label={`Day ${dayStr}, ${item.dateLabel} — locked under snow until ${item.shortDate}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                      }
                    }}
                    className="relative h-[80px] sm:h-[86px] rounded-[10px] border border-line-solid bg-surface-2/85 overflow-hidden px-2.5 py-2 flex flex-col justify-between text-left"
                  >
                    <SnowCap
                      position="cover"
                      seed={seed}
                      initialLevel={0.98}
                    />
                    <div className="relative z-10 flex items-center justify-between text-[11px] font-medium text-fg-dim">
                      <span>{dayStr}</span>
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="relative z-10">
                      <div className="text-[11.5px] font-medium text-fg-muted leading-tight">
                        {item.shortDate}
                      </div>
                      <div className="text-[10px] text-fg-dim leading-tight mt-0.5">
                        Locked
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.dateIso}
                  data-snow-collect
                  data-twelve-day={item.dayNumber}
                  data-twelve-locked="false"
                  className="relative h-[80px] sm:h-[86px]"
                >
                  <SnowCap
                    position="ledge"
                    seed={seed}
                    className="!-top-[12px] !left-[4px] !right-[4px] !h-[20px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setOpenIndex((prev) => (prev === idx ? null : idx))
                    }
                    aria-expanded={isSelected}
                    aria-label={`Day ${dayStr}, ${item.dateLabel} — ${item.title}`}
                    data-cursor="pointer"
                    className={clsx(
                      'w-full h-full rounded-[10px] border px-2.5 py-2 flex flex-col justify-between text-left transition-colors duration-200 cursor-pointer relative z-10',
                      isSelected
                        ? 'bg-bg border-fg shadow-sm'
                        : isCurrent
                          ? 'bg-surface-2 border-accent hover:bg-bg'
                          : 'bg-bg/85 border-line-solid hover:bg-bg hover:border-fg/35'
                    )}
                  >
                    <div className="w-full flex items-center justify-between gap-1">
                      <span
                        className={clsx(
                          'text-[11px] font-semibold tracking-tight',
                          isCurrent ? 'text-accent' : 'text-fg-muted'
                        )}
                      >
                        {dayStr}
                      </span>
                      <KindIcon
                        kind={item.kind}
                        className={clsx(
                          'w-3 h-3 shrink-0',
                          isCurrent ? 'text-accent' : 'text-fg-muted'
                        )}
                      />
                    </div>
                    <div className="w-full">
                      <div className="text-[12px] font-medium text-fg leading-tight">
                        {item.shortDate}
                      </div>
                      <div
                        className={clsx(
                          'text-[10px] leading-tight mt-0.5 truncate',
                          isCurrent
                            ? 'text-accent font-medium'
                            : 'text-fg-muted'
                        )}
                      >
                        {isCurrent ? 'Today · Open' : KIND_LABELS[item.kind]}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Small Drawer for the Selected Unlocked Day */}
      {openItem && effectiveOpenIndex !== null && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label={`Day ${openItem.dayNumber} — ${openItem.title}`}
          data-twelve-drawer
          data-snow-collect="fixed"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[75] w-[min(420px,calc(100vw-32px))] rounded-[14px] bg-bg border border-line-solid shadow-[0_20px_50px_rgba(10,10,11,0.16)] p-5 text-left"
        >
          <SnowCap position="ledge" seed={1} />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.045em] text-accent bg-surface px-2.5 py-1 rounded-full border border-line-solid">
                <KindIcon kind={openItem.kind} className="w-3 h-3 shrink-0" />
                <span>
                  Day {String(openItem.dayNumber).padStart(2, '0')} ·{' '}
                  {openItem.dateLabel}
                </span>
              </span>
              <span className="text-[11px] font-medium text-fg-muted">
                {KIND_LABELS[openItem.kind]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenIndex(null)}
              aria-label="Close Twelve days drawer"
              data-cursor="pointer"
              className="w-7 h-7 rounded-full border border-line-solid bg-surface hover:bg-surface-2 flex items-center justify-center text-fg shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <h3 className="mt-3.5 t-title-lg text-fg">{openItem.title}</h3>

          {openItem.metric && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-medium text-accent">
              <SnowflakeMark className="w-3 h-3 shrink-0" />
              <span>{openItem.metric}</span>
            </div>
          )}

          <p className="mt-2.5 t-body-sm text-fg-muted leading-relaxed">
            {openItem.body}
          </p>

          <div className="mt-4 pt-3.5 border-t border-line flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={effectiveOpenIndex <= 0}
                onClick={() =>
                  setOpenIndex((prev) =>
                    prev !== null && prev > 0 ? prev - 1 : prev
                  )
                }
                aria-label="Previous day"
                data-cursor="pointer"
                className="w-7 h-7 rounded-full border border-line-solid flex items-center justify-center text-fg disabled:opacity-35 cursor-pointer disabled:cursor-default hover:bg-surface transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={effectiveOpenIndex >= activeIdx}
                onClick={() =>
                  setOpenIndex((prev) =>
                    prev !== null && prev < activeIdx ? prev + 1 : prev
                  )
                }
                aria-label="Next day"
                data-cursor="pointer"
                className="w-7 h-7 rounded-full border border-line-solid flex items-center justify-center text-fg disabled:opacity-35 cursor-pointer disabled:cursor-default hover:bg-surface transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {openItem.href && openItem.ctaLabel ? (
              <Link
                href={openItem.href}
                onClick={() => setOpenIndex(null)}
                data-cursor="link"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg hover:text-accent transition-colors"
              >
                <span>{openItem.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="text-[11.5px] text-fg-dim font-medium">
                GLAD Studio · Vrindavan
              </span>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
