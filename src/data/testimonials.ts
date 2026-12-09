export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  company: string;
  clientName: string;
  quote: string;
  outcome: string;
  avatarSrc: string;
  verified: boolean;
}

export const testimonialsData: TestimonialItem[] = [
  {
    id: '01',
    name: 'Prayas NGO Team',
    role: 'Community Leaders · Prayas NGO',
    company: 'Prayas NGO',
    clientName: 'Prayas NGO',
    quote:
      "The Prayas mobile app, public website, and admin portal transformed how we coordinate blood donations and medical equipment lending. It's now the complete backbone of our operations.",
    outcome: '10,000+ Community Reach',
    avatarSrc: '/clients/prayas.jpg',
    verified: true,
  },
  {
    id: '02',
    name: 'Rakesh Khetan',
    role: 'Owner & Operator · GLA Canteen',
    company: 'GLA Canteen',
    clientName: 'GLA Canteen',
    quote:
      'GLAD Studio’s Canteen Inventory & Customer Management app transformed our daily stock tracking, customer billing, and kitchen procurement, giving us live visibility across every counter and eliminating wastage.',
    outcome: 'Zero Stock Discrepancies',
    avatarSrc: '/clients/gla-canteen.png',
    verified: true,
  },
  {
    id: '03',
    name: 'Nitesh Khandelwal',
    role: 'Founder & Director · Earth Travels India',
    company: 'Earth Travels India',
    clientName: 'Earth Travels India',
    quote:
      'The website developed for Earth Travels India presents our travel packages and services beautifully, significantly elevating our online presence.',
    outcome: '3x Online Inquiries',
    avatarSrc: '/clients/earth-travels.png',
    verified: true,
  },
  {
    id: '04',
    name: 'Raj Chaudhary',
    role: 'Founder & Director · Shri Yamuna Infra',
    company: 'Shri Yamuna Infra',
    clientName: 'Shri Yamuna Infra',
    quote:
      'The custom real estate CRM and companion app built for Shri Yamuna Infra streamlined buyer inquiries, site visit scheduling, and unit inventory across our Vrindavan communities like Tulsi Wings — giving our team complete clarity from first inquiry to possession.',
    outcome: '2.5x Faster Deal Closures',
    avatarSrc: '/clients/yamuna-infra-alt.svg',
    verified: true,
  },
  {
    id: '05',
    name: 'Prince Agrawal',
    role: 'CEO · Shri Bhagwat Group (Brij Properties)',
    company: 'Brij Properties',
    clientName: 'Brij Properties',
    quote:
      'Our Brij Properties CRM and mobile app unified plot inventory, broker follow-ups, and customer booking ledgers across our Mathura, Vrindavan, and Govardhan townships — replacing scattered spreadsheets with real-time pipeline control.',
    outcome: '100% Real-Time Plot Inventory',
    avatarSrc: '/clients/brij-properties.webp',
    verified: true,
  },
  {
    id: '06',
    name: 'Dinesh Singh Rajput',
    role: 'Founder & Principal Educator · Quick2Learn',
    company: 'Quick2Learn',
    clientName: 'Quick2Learn',
    quote:
      'The Quick2Learn website and student app brought our 25+ years of Maths and Science coaching in Mathura online — making batch discovery, free revision lectures, and parent inquiries effortless across CBSE and ICSE classes.',
    outcome: '2x Student Batch Inquiries',
    avatarSrc: '/clients/quick2learn.png',
    verified: true,
  },
  {
    id: '07',
    name: 'Madhav Pandit Ji',
    role: 'Braj Pilgrimage Guide · Vrindavan Guide',
    company: 'Vrindavan Guide',
    clientName: 'Vrindavan Guide',
    quote:
      'Having a dedicated bilingual website built for pilgrims visiting Vrindavan, Mathura, and Govardhan transformed how devotees discover our Braj Yatra itineraries and book personal temple darshan tours directly on WhatsApp.',
    outcome: 'Direct Pilgrim Bookings Worldwide',
    avatarSrc: '/clients/vrindavan-guide-icon.png',
    verified: true,
  },
];
