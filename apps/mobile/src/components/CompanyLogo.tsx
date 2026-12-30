import React, { useState } from 'react';
import {
  Image,
  ImageLoadEvent,
  ImageSourcePropType,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GladFonts } from '@/constants/gladTheme';

interface BrandAsset {
  source: ImageSourcePropType;
  bg: string;
  borderColor?: string;
  padding: number;
  resizeMode: 'contain' | 'cover';
}

const SHRI_VRINDA_LOGO =
  require('../../assets/images/logos/shri-vrinda.png') as ImageSourcePropType;
const SHRI_YAMUNA_LOGO =
  require('../../assets/images/logos/shri-yamuna-infra.jpg') as ImageSourcePropType;
const BRIJ_HERITAGE_LOGO =
  require('../../assets/images/logos/brij-heritage.png') as ImageSourcePropType;
const QUICK2LEARN_LOGO =
  require('../../assets/images/logos/quick2learn-icon.png') as ImageSourcePropType;
const GLAD_STUDIO_LOGO =
  require('../../assets/images/brand-logo.png') as ImageSourcePropType;
const SETTLEDESK_LOGO =
  require('../../assets/images/cards/pulse-settledesk.jpg') as ImageSourcePropType;

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.in',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'example.com',
  'test.com',
]);

const MONOGRAM_PALETTES = [
  { bg: '#EAF1FF', border: '#D2E1FC', fg: '#1D4ED8' },
  { bg: '#ECFDF5', border: '#C6F0DD', fg: '#047857' },
  { bg: '#FEF3C7', border: '#F8DF9D', fg: '#B45309' },
  { bg: '#F3EEFE', border: '#DDD3FA', fg: '#6D28D9' },
  { bg: '#E6F6F7', border: '#BEE8EC', fg: '#0E7490' },
  { bg: '#FDF2F4', border: '#F7D2DA', fg: '#BE123C' },
];

function matchBundledBrand(company?: string, email?: string): BrandAsset | null {
  const hay = `${company ?? ''} ${email ?? ''}`.toLowerCase();
  if (/yamuna/.test(hay)) {
    return {
      source: SHRI_YAMUNA_LOGO,
      bg: '#00224E',
      borderColor: '#0A3163',
      padding: 0,
      resizeMode: 'cover',
    };
  }
  if (/vrinda/.test(hay)) {
    return {
      source: SHRI_VRINDA_LOGO,
      bg: '#FFFFFF',
      borderColor: '#E2E9F5',
      padding: 5,
      resizeMode: 'contain',
    };
  }
  if (/brij/.test(hay)) {
    return {
      source: BRIJ_HERITAGE_LOGO,
      bg: '#FAF4E8',
      borderColor: '#E9D9BD',
      padding: 0,
      resizeMode: 'cover',
    };
  }
  if (/quick\s*2\s*learn|quick2learn|q2l/.test(hay)) {
    return {
      source: QUICK2LEARN_LOGO,
      bg: '#FFFFFF',
      borderColor: '#E2E9F5',
      padding: 3,
      resizeMode: 'contain',
    };
  }
  if (/settledesk/.test(hay)) {
    return {
      source: SETTLEDESK_LOGO,
      bg: '#FAF1E2',
      borderColor: '#EEDCC1',
      padding: 0,
      resizeMode: 'cover',
    };
  }
  if (/gladstudio|glad\s*studio|glad\s*hms/.test(hay)) {
    return {
      source: GLAD_STUDIO_LOGO,
      bg: '#FFFFFF',
      borderColor: '#E2E9F5',
      padding: 5,
      resizeMode: 'contain',
    };
  }
  return null;
}

function extractCorporateDomain(email?: string): string | null {
  const trimmed = (email ?? '').trim().toLowerCase();
  const at = trimmed.lastIndexOf('@');
  if (at <= 0) return null;
  const domain = trimmed.slice(at + 1);
  if (!domain.includes('.') || domain.endsWith('.example') || FREE_EMAIL_DOMAINS.has(domain)) {
    return null;
  }
  return domain;
}

function getInitials(label: string): string {
  const words = label
    .trim()
    .split(/[\s.&/-]+/)
    .filter(Boolean);
  if (words.length === 0) return 'GL';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
}

function getPalette(label: string) {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_PALETTES[hash % MONOGRAM_PALETTES.length];
}

export function CompanyLogo({
  company,
  email,
  logoUrl,
  size = 44,
}: {
  company?: string;
  email?: string;
  logoUrl?: string | null;
  size?: number;
}) {
  const radius = Math.round(size * 0.31);
  const cleanUrl = (logoUrl ?? '').trim();
  const validRemoteUrl = /^https?:\/\/.+/i.test(cleanUrl) ? cleanUrl : null;
  const bundled = matchBundledBrand(company, email);
  const corpDomain = !validRemoteUrl && !bundled ? extractCorporateDomain(email) : null;
  const domainFaviconUrl = corpDomain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(corpDomain)}&sz=128`
    : null;

  const [failedRemoteUrl, setFailedRemoteUrl] = useState<string | null>(null);
  const [loadedFaviconUrl, setLoadedFaviconUrl] = useState<string | null>(null);
  const [failedFaviconUrl, setFailedFaviconUrl] = useState<string | null>(null);

  const remoteFailed = Boolean(validRemoteUrl && failedRemoteUrl === validRemoteUrl);
  const faviconReady = Boolean(
    domainFaviconUrl &&
      loadedFaviconUrl === domainFaviconUrl &&
      failedFaviconUrl !== domainFaviconUrl
  );
  const faviconFailed = Boolean(domainFaviconUrl && failedFaviconUrl === domainFaviconUrl);

  if (validRemoteUrl && !remoteFailed) {
    return (
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: '#FFFFFF',
            borderColor: '#E2E9F5',
            borderWidth: 1,
            padding: Math.max(3, Math.round(size * 0.1)),
          },
        ]}
      >
        <Image
          source={{ uri: validRemoteUrl }}
          resizeMode="contain"
          style={styles.fullImg}
          onError={() => setFailedRemoteUrl(validRemoteUrl)}
        />
      </View>
    );
  }

  if (bundled) {
    return (
      <View
        style={[
          styles.frame,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: bundled.bg,
            borderColor: bundled.borderColor ?? '#E2E9F5',
            borderWidth: 1,
            padding: bundled.padding,
          },
        ]}
      >
        <Image
          source={bundled.source}
          resizeMode={bundled.resizeMode}
          style={styles.fullImg}
        />
      </View>
    );
  }

  const label = (company ?? email ?? 'GL').trim();
  const palette = getPalette(label);
  const initials = getInitials(label);

  const handleFaviconLoad = (e: ImageLoadEvent) => {
    const src = e.nativeEvent?.source;
    // Ignore Google's default 16x16 generic globe placeholder
    if (src && src.width >= 32 && src.height >= 32) {
      setLoadedFaviconUrl(domainFaviconUrl);
    } else {
      setFailedFaviconUrl(domainFaviconUrl);
    }
  };

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: faviconReady ? '#FFFFFF' : palette.bg,
          borderColor: faviconReady ? '#E2E9F5' : palette.border,
          borderWidth: 1,
        },
      ]}
    >
      {!faviconReady ? (
        <Text
          style={[
            styles.initials,
            {
              color: palette.fg,
              fontSize: Math.round(size * 0.36),
            },
          ]}
        >
          {initials}
        </Text>
      ) : null}
      {domainFaviconUrl && !faviconFailed ? (
        <Image
          source={{ uri: domainFaviconUrl }}
          resizeMode="contain"
          onLoad={handleFaviconLoad}
          onError={() => setFailedFaviconUrl(domainFaviconUrl)}
          style={[
            styles.faviconOverlay,
            {
              opacity: faviconReady ? 1 : 0,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    position: 'relative',
  },
  fullImg: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontFamily: GladFonts.bold,
    letterSpacing: -0.3,
  },
  faviconOverlay: {
    position: 'absolute',
    top: 5,
    right: 5,
    bottom: 5,
    left: 5,
    width: undefined,
    height: undefined,
  },
});
