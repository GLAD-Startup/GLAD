export const GladColors = {
  // Airy Google Material 3 tonal surfaces
  bg: '#F4F6FB',
  surface: '#FFFFFF',
  surface2: '#ECEFFA',
  surface3: '#E2E7F7',
  lavender: '#C7C2FF',
  lavenderSoft: '#EEECFF',

  // Deep dark obsidian-navy matching the GLAD G-arrow brand mark
  dark: '#060914',
  dark2: '#0F1629',
  darkGlass: 'rgba(255, 255, 255, 0.08)',
  darkBorder: 'rgba(255, 255, 255, 0.12)',

  // Text & ink
  fg: '#0F172A',
  fgMuted: '#5B6476',
  fgDim: '#94A3B8',
  inkOnDark: '#F8FAFC',
  inkOnDarkMuted: 'rgba(248, 250, 252, 0.68)',

  // Brand electric blue & violet (from app logo)
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  primarySoft: '#E8F0FE',
  primaryInk: '#174EA6',
  violet: '#6D28D9',
  violetSoft: '#EFEAFE',
  cyanAccent: '#38BDF8',

  // Hairlines & containers
  line: 'rgba(15, 23, 42, 0.07)',
  lineSolid: '#E4E9F2',
  railBg: '#0B1120',
  railFg: '#F8FAFC',

  // Status tokens
  accent: '#1D4ED8',
  accentBright: '#60A5FA',
  success: '#0F766E',
  successSoft: '#CCFBF1',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
} as const;

export const GladFonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const GladRadii = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
  pill: 999,
} as const;

export const GladSpacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
} as const;

export const GladShadows = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
} as const;
