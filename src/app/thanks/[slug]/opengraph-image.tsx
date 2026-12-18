import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { testimonialsData, getTestimonialBySlug } from '@/data/testimonials';
import { leadershipTeam } from '@/data/values';

export const dynamicParams = false;

export const alt = 'Thank-you postcard from GLAD Studio';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export function generateStaticParams() {
  return testimonialsData.map((item) => ({
    slug: item.slug,
  }));
}

const geistRegularPromise = readFile(
  join(
    process.cwd(),
    'node_modules',
    'next',
    'dist',
    'compiled',
    '@vercel',
    'og',
    'Geist-Regular.ttf'
  )
);

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = getTestimonialBySlug(slug);
  const clientOrg = item?.company ?? 'Partner';
  const outcome = item?.outcome ?? 'Built together';
  const founderLine = leadershipTeam.map((m) => m.name).join('  ·  ');
  const fontData = await geistRegularPromise;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FBFBF9',
          padding: 48,
          fontFamily: 'Geist',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: '#F2F2EE',
            border: '2px solid #E2E2DD',
            borderRadius: 24,
            padding: '54px 60px 46px 60px',
          }}
        >
          {/* Subtle Snow Cap Ledge Along Card Top */}
          <svg
            width="1060"
            height="34"
            viewBox="0 0 1060 34"
            style={{
              position: 'absolute',
              top: -16,
              left: 20,
            }}
          >
            <defs>
              <linearGradient id="snowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="60%" stopColor="#ECF4FD" />
                <stop offset="100%" stopColor="#C5DCF2" />
              </linearGradient>
            </defs>
            <path
              d="M0 19 Q95 7 210 17 T450 15 T710 17 T930 14 T1060 19 L1060 25 Q950 31 820 24 T560 27 T300 23 T90 27 L0 24 Z"
              fill="url(#snowGrad)"
              stroke="#749AC2"
              strokeWidth="1.5"
            />
          </svg>

          {/* Header Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid rgba(10,10,11,0.13)',
              paddingBottom: 22,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 18,
                letterSpacing: '0.08em',
                color: '#6B6B70',
                textTransform: 'uppercase',
              }}
            >
              {'GLAD STUDIO · VRINDAVAN'}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: '#FBFBF9',
                border: '1px solid #E2E2DD',
                borderRadius: 999,
                padding: '8px 18px',
                fontSize: 18,
                color: '#4E6B00',
              }}
            >
              {outcome}
            </div>
          </div>

          {/* Center Greeting */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 34,
                color: '#6B6B70',
                letterSpacing: '-0.02em',
              }}
            >
              {'Thank you,'}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 66,
                lineHeight: 1.05,
                color: '#0A0A0B',
                letterSpacing: '-0.03em',
              }}
            >
              {`${clientOrg}.`}
            </div>
          </div>

          {/* Sign-Off Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderTop: '1px solid rgba(10,10,11,0.13)',
              paddingTop: 22,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 20,
                color: '#0A0A0B',
              }}
            >
              {founderLine}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 20,
                color: '#6B6B70',
              }}
            >
              {'gladstudio.net'}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: 'Geist',
          data: fontData,
          style: 'normal',
          weight: 400,
        },
      ],
    }
  );
}
