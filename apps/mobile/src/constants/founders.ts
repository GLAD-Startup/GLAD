import { ImageSourcePropType } from 'react-native';

export type FounderKey = 'arjun' | 'jatin' | 'parth' | 'somesh';

export interface FounderPortraitSpec {
  key: FounderKey;
  source: ImageSourcePropType;
  bg: string;
  aspectRatio: number;
  // Avatar head-and-shoulders framing inside a square container of `size`
  avatarWidthMult: number;
  headCenterXPct: number;
  topYPct: number;
  topPaddingPct: number;
  // Cockpit Inbound SLA hero card framing
  heroHeightPct: `${number}%`;
  heroRightOffset: number;
  heroBottomOffset: number;
}

export const FOUNDER_PORTRAITS: Record<FounderKey, FounderPortraitSpec> = {
  arjun: {
    key: 'arjun',
    source: require('../../assets/images/founders/arjun-cutout.png'),
    bg: '#EAF3FC',
    aspectRatio: 376 / 491,
    avatarWidthMult: 1.88,
    headCenterXPct: 0.479,
    topYPct: 0.041,
    topPaddingPct: 0.06,
    heroHeightPct: '75%',
    heroRightOffset: -13,
    heroBottomOffset: -2,
  },
  jatin: {
    key: 'jatin',
    source: require('../../assets/images/founders/jatin-cutout.png'),
    bg: '#EFEDFA',
    aspectRatio: 422 / 678,
    avatarWidthMult: 1.58,
    headCenterXPct: 0.441,
    topYPct: 0.041,
    topPaddingPct: 0.06,
    heroHeightPct: '82%',
    heroRightOffset: -6,
    heroBottomOffset: -2,
  },
  parth: {
    key: 'parth',
    source: require('../../assets/images/founders/parth-cutout.png'),
    bg: '#EAF6EC',
    aspectRatio: 646 / 684,
    avatarWidthMult: 1.36,
    headCenterXPct: 0.548,
    topYPct: 0.041,
    topPaddingPct: 0.06,
    heroHeightPct: '73%',
    heroRightOffset: -10,
    heroBottomOffset: -3,
  },
  somesh: {
    key: 'somesh',
    source: require('../../assets/images/founders/somesh-cutout.png'),
    bg: '#FCF5E3',
    aspectRatio: 498 / 557,
    avatarWidthMult: 1.44,
    headCenterXPct: 0.43,
    topYPct: 0.039,
    topPaddingPct: 0.06,
    heroHeightPct: '74%',
    heroRightOffset: -9,
    heroBottomOffset: -3,
  },
};

export function getFounderPortrait(
  name?: string | null,
  email?: string | null
): FounderPortraitSpec | null {
  const firstWord = (name ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (firstWord && firstWord in FOUNDER_PORTRAITS) {
    return FOUNDER_PORTRAITS[firstWord as FounderKey];
  }
  const emailPrefix = (email ?? '').trim().toLowerCase().split('@')[0] ?? '';
  for (const key of Object.keys(FOUNDER_PORTRAITS) as FounderKey[]) {
    if (emailPrefix.includes(key)) {
      return FOUNDER_PORTRAITS[key];
    }
  }
  return null;
}

export function getAvatarFrameStyle(spec: FounderPortraitSpec, size: number) {
  const width = size * spec.avatarWidthMult;
  const height = width / spec.aspectRatio;
  const left = size * 0.5 - width * spec.headCenterXPct;
  const top = size * spec.topPaddingPct - height * spec.topYPct;
  return { width, height, left, top };
}
