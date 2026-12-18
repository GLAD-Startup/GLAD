export interface NavLink {
  label: string;
  href: string;
}

export interface SocialLink {
  name: string;
  url: string;
  handle?: string;
}

export interface ContactChannel {
  label: string;
  href: string;
  external: boolean;
}

export const cyclingWords = [
  'संकल्प',
  'कुशलता',
  'निष्ठा',
  'दक्षता',
  'गुणवत्ता',
] as const;

export const festiveCyclingWords = [
  'उमंग',
  'आनंद',
  'कृतज्ञता',
  'शुभारंभ',
] as const;

export interface HolidayHoursConfig {
  closedDates: readonly string[];
  message: string;
}

export const holidayHours: HolidayHoursConfig = {
  closedDates: [],
  message: '',
};

export const calCtaLabels = {
  festive: 'Plan your 2027 build',
  intro: 'Book a Call',
  footer: 'Book a Discovery Call',
  floating: 'Book a Call',
} as const;

export const siteConfig = {
  name: 'GLAD Studio',
  tagline: 'Web, Mobile & AI Product Engineering',
  legalName: 'GLAD Studio',
  foundedYear: 2024,
  location: {
    city: 'Vrindavan',
    state: 'Uttar Pradesh',
    country: 'India',
    countryHi: 'भारत',
    fullAddress: 'Vrindavan, Uttar Pradesh, India',
    coordinates: '27.5806° N, 77.7006° E',
  },
  contact: {
    email: 'contact@gladstudio.net',
    inquiryEmail: 'sayhi@gladstudio.net',
    phone: '+91 93514 05078',
    phoneDisplay: '+91 (0) Vrindavan Studio',
    calLink: 'arjun-rajput-2mdsis',
    calUrl: 'https://cal.com/arjun-rajput-2mdsis',
  },
  socials: {
    upwork: 'https://www.upwork.com/agencies/2070043441987395021/',
    x: 'https://x.com/_GLAD_Studio',
    linkedin: 'https://www.linkedin.com/company/glad-studio-2k26',
    instagram: 'https://www.instagram.com/__gladstudio/',
    reddit: 'https://www.reddit.com/r/GLADStudio/s/z5nCr2xFAK',
  },
  navLinks: [
    { label: 'Home', href: '/' },
    { label: 'Work', href: '/work' },
    { label: 'Services', href: '/services' },
    { label: 'Insights', href: '/insights' },
    { label: 'Contact', href: '/contact' },
  ] as NavLink[],
  contactLinks: [
    {
      label: 'Hire us on Upwork',
      href: 'https://www.upwork.com/agencies/2070043441987395021/',
      external: true,
    },
    {
      label: 'Office: Vrindavan, Uttar Pradesh, India.',
      href: 'https://maps.google.com/?q=Vrindavan,Uttar+Pradesh,India',
      external: true,
    },
    {
      label: 'Follow us on X (Twitter)',
      href: 'https://x.com/_GLAD_Studio',
      external: true,
    },
    {
      label: 'Connect on LinkedIn',
      href: 'https://www.linkedin.com/company/glad-studio-2k26',
      external: true,
    },
    {
      label: 'contact@gladstudio.net',
      href: 'mailto:contact@gladstudio.net',
      external: false,
    },
  ] as ContactChannel[],
  footer: {
    wordRail: ['Independent', 'Senior Team', 'Multidisciplinary', 'India-Based'],
    mission:
      'An engineering-focused software and AI product studio building custom digital products, SaaS platforms, AI systems, and business automation solutions.',
    /** Static SSR fallback copyright; client renders visitor local year dynamically via useVisitorYear() */
    copyright: '© 2026 GLAD Studio',
  },
};
