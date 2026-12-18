import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { testimonialsData, getTestimonialBySlug } from '@/data/testimonials';
import { leadershipTeam } from '@/data/values';
import { siteConfig } from '@/data/site';
import SnowCap from '@/components/christmas/SnowCap';

export const dynamicParams = false;

export function generateStaticParams() {
  return testimonialsData.map((item) => ({
    slug: item.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = getTestimonialBySlug(slug);

  if (!item) {
    return {
      title: 'Thank You — GLAD Studio',
      robots: { index: false, follow: false },
    };
  }

  const title = `Thank you, ${item.company} — GLAD Studio`;
  const description = `${item.company} · ${item.outcome} — A thank-you note from the founders of GLAD Studio.`;

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: {
        index: false,
        follow: false,
      },
    },
    openGraph: {
      title,
      description,
      url: `https://gladstudio.net/thanks/${item.slug}`,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function ThanksClientPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = getTestimonialBySlug(slug);

  if (!item) {
    notFound();
  }

  const seed = (Number(item.id) % 3) as 0 | 1 | 2;
  const founderNames = leadershipTeam.map((member) => member.name);

  return (
    <main className="min-h-screen bg-bg pt-[112px] pb-20 px-[20px] md:px-[40px] flex items-center justify-center">
      <article
        data-snow-collect
        className="relative w-full max-w-[680px] bg-surface border border-line-solid rounded-[14px] p-6 sm:p-10 md:p-12 shadow-sm"
      >
        <SnowCap position="ledge" seed={seed} />

        {/* Card Header: Studio Tag & Client Mark */}
        <div className="flex items-center justify-between gap-4 border-b border-line pb-5">
          <span className="t-eyebrow text-fg-muted tracking-[0.06em]">
            {siteConfig.name} · {siteConfig.location.city}
          </span>
          <div className="w-10 h-10 rounded-[10px] overflow-hidden relative bg-bg border border-line-solid shrink-0">
            <Image
              src={item.avatarSrc}
              alt={item.company}
              fill
              unoptimized
              className="object-contain p-1"
            />
          </div>
        </div>

        {/* Main Postcard Greeting */}
        <header className="mt-7">
          <h1 className="t-heading text-fg tracking-[-0.02em]">
            Thank you, {item.company}.
          </h1>
        </header>

        {/* Client Outcome Metric */}
        <div className="mt-6 rounded-[10px] bg-bg border border-line-solid px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
          <span className="t-eyebrow text-accent">Delivered Outcome</span>
          <span className="text-[15px] font-medium text-fg">{item.outcome}</span>
        </div>

        {/* Founders' Personal Sentence (filled via src/data/testimonials.ts founderNote TODO) */}
        {item.founderNote.trim().length > 0 && (
          <p className="mt-6 t-body text-fg-muted leading-[1.6]">
            {item.founderNote}
          </p>
        )}

        {/* Four Founders Sign-Off */}
        <footer className="mt-8 pt-6 border-t border-line flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="flex flex-col gap-1.5">
            <span className="t-eyebrow text-fg-muted">With gratitude,</span>
            <p className="t-body-sm font-medium text-fg leading-snug">
              {founderNames.join(' · ')}
            </p>
            <span className="text-[12px] text-fg-muted">
              Founders, {siteConfig.name}
            </span>
          </div>

          <Link
            href="/"
            className="t-label text-fg-muted hover:text-fg transition-colors inline-flex items-center gap-1.5 shrink-0"
          >
            <span>gladstudio.net</span>
            <span aria-hidden="true">→</span>
          </Link>
        </footer>
      </article>
    </main>
  );
}
