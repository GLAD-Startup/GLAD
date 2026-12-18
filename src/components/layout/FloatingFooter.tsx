'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Briefcase, LayoutGrid, Mail, Phone, ArrowUp, Snowflake } from 'lucide-react';
import clsx from 'clsx';
import { openCalModal } from '@/components/providers/CalProvider';
import SnowCap from '@/components/christmas/SnowCap';
import { calCtaLabels, siteConfig } from '@/data/site';
import { useFestive, useSnowEnabled, setSnowEnabled } from '@/lib/festive';

export default function FloatingFooter() {
  const isFestive = useFestive();
  const snowEnabled = useSnowEnabled();
  const [isVisible, setIsVisible] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY || document.documentElement.scrollTop;
          const diff = currentScrollY - lastScrollY.current;

          // Check if we are reaching the main footer
          const footer = document.getElementById('footer') || document.querySelector('footer');
          let isNearFooter = false;

          if (footer) {
            const footerRect = footer.getBoundingClientRect();
            // If top of footer enters within 80px of bottom of viewport
            if (footerRect.top <= window.innerHeight + 20) {
              isNearFooter = true;
            }
          }

          // Also check overall document scroll distance from bottom
          const totalDocHeight = document.documentElement.scrollHeight;
          const scrollBottom = currentScrollY + window.innerHeight;
          if (totalDocHeight - scrollBottom < 250) {
            isNearFooter = true;
          }

          // If we are reaching the main footer: always hide
          if (isNearFooter) {
            setIsVisible(false);
          }
          // When scrolled past initial header / hero threshold (> 120px) and not near footer
          else if (currentScrollY > 120) {
            // Scrolling down (diff > 2): brings the floating footer UP
            if (diff > 2) {
              setIsVisible(true);
            }
            // Scrolling up (diff < -5): hides the floating footer
            else if (diff < -5) {
              setIsVisible(false);
            }
          } else {
            // At the very top of the page: hide
            setIsVisible(false);
          }

          lastScrollY.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    const lenis = (
      window as unknown as {
        lenis?: {
          scrollTo: (
            target: number | string | HTMLElement,
            opts?: { duration?: number }
          ) => void;
        };
      }
    ).lenis;

    if (lenis) {
      lenis.scrollTo(0, { duration: 1.2 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div
      id="floating-footer"
      className={clsx(
        'fixed bottom-4 sm:bottom-6 inset-x-0 z-50 flex justify-center pointer-events-none px-2 sm:px-4 transition-all duration-500 ease-[cubic-bezier(0.25,1,0.5,1)]',
        isVisible
          ? 'translate-y-0 opacity-100 scale-100'
          : 'translate-y-16 opacity-0 scale-95'
      )}
    >
      <nav
        aria-label="Floating Quick Navigation"
        data-snow-collect="fixed"
        className={clsx(
          'relative pointer-events-auto flex items-center gap-0.5 sm:gap-1.5 p-1 sm:p-1.5 md:p-2 rounded-full',
          'bg-[#FBFBF9]/92 backdrop-blur-xl',
          'border border-black/[0.08]',
          'shadow-[0_12px_36px_rgba(0,0,0,0.10),0_2px_6px_rgba(0,0,0,0.04)] select-none max-w-[calc(100vw-16px)]'
        )}
      >
        <SnowCap position="ledge" seed={2} className="left-[16px] right-[16px] -top-[10px] h-[16px]" />
        {isFestive && (
          <button
            type="button"
            onClick={() => setSnowEnabled(!snowEnabled)}
            aria-pressed={snowEnabled}
            aria-label={snowEnabled ? 'Snow on — turn snow off' : 'Snow off — turn snow on'}
            data-cursor="pointer"
            className={clsx(
              'flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-[12px] font-medium border transition-all duration-200 cursor-pointer shrink-0',
              snowEnabled
                ? 'bg-fg/[0.06] border-fg/15 text-fg hover:bg-fg/[0.10]'
                : 'bg-transparent border-black/[0.08] text-fg-muted hover:text-fg hover:bg-black/[0.04]'
            )}
          >
            <Snowflake
              className={clsx(
                'w-3.5 h-3.5 shrink-0',
                snowEnabled ? 'text-accent' : 'text-fg-dim'
              )}
              aria-hidden="true"
            />
            <span className="hidden sm:inline whitespace-nowrap">
              {snowEnabled ? 'Snow on' : 'Snow off'}
            </span>
          </button>
        )}
        {/* Services Link */}
        <Link
          href="/services"
          data-cursor="link"
          className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 rounded-full text-[10.5px] sm:text-[13px] font-medium text-fg/80 hover:text-fg hover:bg-black/[0.04] transition-all duration-200 shrink-0"
        >
          <Briefcase className="hidden min-[420px]:block w-3.5 h-3.5 text-fg/70" />
          <span className="text-fg">Services</span>
        </Link>

        {/* Work Link */}
        <Link
          href="/work"
          data-cursor="link"
          className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 rounded-full text-[10.5px] sm:text-[13px] font-medium text-fg/80 hover:text-fg hover:bg-black/[0.04] transition-all duration-200 shrink-0"
        >
          <LayoutGrid className="hidden min-[420px]:block w-3.5 h-3.5 text-fg/70" />
          <span className="text-fg">Work</span>
        </Link>

        {/* Contact Link */}
        <Link
          href="/contact"
          data-cursor="link"
          className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-3.5 py-1.5 rounded-full text-[10.5px] sm:text-[13px] font-medium text-fg/80 hover:text-fg hover:bg-black/[0.04] transition-all duration-200 shrink-0"
        >
          <Mail className="hidden min-[420px]:block w-3.5 h-3.5 text-fg/70" />
          <span className="text-fg">Contact</span>
        </Link>

        {/* Book a Call Action Pill */}
        <button
          type="button"
          data-cal-link={siteConfig.contact.calLink}
          data-cal-config='{"layout":"month_view"}'
          onClick={() => openCalModal(siteConfig.contact.calLink)}
          data-cursor="pointer"
          className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-4 py-1.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-[10.5px] sm:text-[13px] font-medium shadow-[0_2px_10px_rgba(22,163,74,0.3)] transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer shrink-0"
        >
          <Phone className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current shrink-0" />
          <span className="whitespace-nowrap">
            {isFestive ? calCtaLabels.festive : calCtaLabels.floating}
          </span>
        </button>

        {/* Scroll To Top Button */}
        <button
          type="button"
          onClick={scrollToTop}
          data-cursor="pointer"
          aria-label="Scroll to top"
          className="w-[28px] h-[28px] sm:w-[34px] sm:h-[34px] rounded-full border border-black/[0.08] bg-white/80 hover:bg-white flex items-center justify-center text-fg hover:text-accent shadow-sm transition-all duration-200 shrink-0 cursor-pointer ml-0.5"
        >
          <ArrowUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-fg" />
        </button>
      </nav>
    </div>
  );
}
