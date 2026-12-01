// Demo content used by `npm run seed`.
export const img = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=75`;
export const rupees = (n: number) => Math.round(n * 100);

const dinner = [{ open: '12:00', close: '15:30' }, { open: '19:00', close: '23:30' }];

export const restaurant = {
  slug: 'saffron-ember',
  name: 'Saffron & Ember',
  tagline: 'Modern Indian kitchen · charcoal, spice and slow fires',
  description:
    'A neighbourhood dining room where regional Indian recipes meet the open flame. Our tandoor burns from noon, ' +
    'our biryani is sealed in dum handi, and every masala is ground in-house each morning.',
  heroImageUrl: img('1517248135467-4c7edcad34c4'),
  cuisine: ['North Indian', 'Mughlai', 'Bengali', 'Tandoor'],
  address: { line1: '12 Lake View Road, Ballygunge', city: 'Kolkata', state: 'West Bengal', postalCode: '700019', country: 'India' },
  geo: { lat: 22.5245, lng: 88.3639 },
  phone: '+91 33 4000 1234',
  email: 'reservations@saffron-ember.example',
  whatsapp: '+91 90000 12345',
  social: { instagram: 'https://instagram.com/', facebook: 'https://facebook.com/' },
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  taxRateBps: 500,
  maxDiscountPercent: 20,
  openingHours: [
    { day: 0, closed: false, periods: [{ open: '12:00', close: '16:00' }, { open: '19:00', close: '23:30' }] },
    { day: 1, closed: true, periods: [] },
    { day: 2, closed: false, periods: dinner },
    { day: 3, closed: false, periods: dinner },
    { day: 4, closed: false, periods: dinner },
    { day: 5, closed: false, periods: [{ open: '12:00', close: '15:30' }, { open: '19:00', close: '23:45' }] },
    { day: 6, closed: false, periods: [{ open: '12:00', close: '16:00' }, { open: '19:00', close: '23:45' }] },
  ],
  holidays: [{ date: '2026-12-25', reason: 'Closed for Christmas Day' }],
  reservation: {
    slotIntervalMinutes: 30,
    durationMinutes: 90,
    bufferMinutes: 15,
    minAdvanceMinutes: 60,
    maxAdvanceDays: 3,
    maxGuests: 12,
    holdWindowMinutes: 45,
    autoConfirm: true,
  },
};

export const tables = [
  ...['T01', 'T02', 'T03', 'T04'].map((n, i) => ({ number: n, capacity: 2, location: 'Window', layout: { x: i, y: 0, shape: 'round' } })),
  ...['T05', 'T06', 'T07', 'T08', 'T09', 'T10'].map((n, i) => ({ number: n, capacity: 4, minCapacity: 2, location: 'Main Hall', layout: { x: i % 3, y: 1 + Math.floor(i / 3), shape: 'square' } })),
  ...['T11', 'T12'].map((n, i) => ({ number: n, capacity: 6, minCapacity: 3, location: 'Main Hall', layout: { x: 3, y: 1 + i, shape: 'rect' } })),
  ...['T13', 'T14'].map((n, i) => ({ number: n, capacity: 4, minCapacity: 2, location: 'Terrace', layout: { x: i, y: 4, shape: 'square' } })),
  { number: 'T15', capacity: 8, minCapacity: 5, location: 'Private Room', layout: { x: 0, y: 5, shape: 'rect' } },
  { number: 'T16', capacity: 12, minCapacity: 8, location: 'Private Room', layout: { x: 1, y: 5, shape: 'rect' } },
];

export type SeedItem = {
  name: string;
  description: string;
  price: number;
  image?: string;
  isVeg: boolean;
  spice?: number;
  featured?: boolean;
  tags?: string[];
  addOns?: { name: string; price: number }[];
};

export const menu: { name: string; description: string; items: SeedItem[] }[] = [
  {
    name: 'Small Plates',
    description: 'To share, or not.',
    items: [
      { name: 'Samosa Chaat', description: 'Crushed Punjabi samosa, chickpeas, tamarind, yoghurt, sev.', price: 245, image: '1601050690597-df0568f70950', isVeg: true, spice: 1, tags: ['street food'] },
      { name: 'Paneer Tikka', description: 'Malai-marinated cottage cheese, charred peppers and onion, mint chutney.', price: 365, image: '1567188040759-fb8a883dc6d8', isVeg: true, spice: 1, featured: true },
      { name: 'Pav Bhaji', description: 'Buttery Mumbai vegetable mash, toasted pav, raw onion, lime.', price: 225, image: '1606491956689-2ea866880c84', isVeg: true, spice: 2, tags: ['street food'] },
      { name: 'Tandoori Chicken (Half)', description: 'Overnight-marinated, kashmiri chilli, smoked over charcoal.', price: 445, image: '1617692855027-33b14f061079', isVeg: false, spice: 2, featured: true },
      { name: 'Chicken Tikka', description: 'Boneless thigh, hung-curd marinade, charred in the tandoor.', price: 415, image: '1628294895950-9805252327bc', isVeg: false, spice: 2 },
      { name: 'Mutton Seekh Kebab', description: 'Hand-minced goat, ginger, green chilli, cooked on the skewer.', price: 475, image: '1599487488170-d11ec9c172f0', isVeg: false, spice: 2 },
    ],
  },
  {
    name: 'Curries',
    description: 'Slow-cooked gravies, best with bread or rice.',
    items: [
      { name: 'Butter Chicken', description: 'Tandoor chicken in a tomato-butter makhani, finished with kasuri methi.', price: 485, image: '1565557623262-b51c2513a641', isVeg: false, spice: 1, featured: true, addOns: [{ name: 'Extra butter', price: 40 }] },
      { name: 'Paneer Butter Masala', description: 'Soft paneer, silky tomato and cashew gravy.', price: 395, image: '1631452180519-c014fe946bc7', isVeg: true, spice: 1 },
      { name: 'Chicken Tikka Masala', description: 'Charred tikka folded into a smoky onion-tomato masala.', price: 465, image: '1588166524941-3bf61a9c41db', isVeg: false, spice: 2 },
      { name: 'Dal Makhani', description: 'Black lentils simmered overnight on the tandoor embers.', price: 325, image: '1585937421612-70a008356fbe', isVeg: true, spice: 0, featured: true },
      { name: 'Kosha Mangsho', description: 'Bengali slow-braised mutton, caramelised onions, mustard oil.', price: 595, image: '1596797038530-2c107229654b', isVeg: false, spice: 3 },
      { name: 'Chingri Malai Curry', description: 'Tiger prawns in coconut milk with whole garam masala.', price: 645, image: '1574484284002-952d92456975', isVeg: false, spice: 1 },
    ],
  },
  {
    name: 'Biryani, Rice & Thali',
    description: 'Sealed and finished on dum.',
    items: [
      { name: 'Chicken Biryani', description: 'Kolkata-style with potato and egg, saffron, kewra.', price: 325, image: '1631515243349-e0cb75fb8d3a', isVeg: false, spice: 2, featured: true, addOns: [{ name: 'Extra potato', price: 30 }, { name: 'Extra egg', price: 30 }] },
      { name: 'Mutton Biryani', description: 'Slow-cooked goat on the bone, layered with aged basmati.', price: 445, image: '1589302168068-964664d93dc0', isVeg: false, spice: 2 },
      { name: 'Hyderabadi Veg Biryani', description: 'Seasonal vegetables, fried onions, mint and saffron.', price: 295, image: '1563379091339-03b21ab4a4f8', isVeg: true, spice: 2 },
      { name: 'Saffron Pulao', description: 'Fragrant basmati, whole spices, saffron, served with raita.', price: 245, image: '1642821373181-696a54913e93', isVeg: true, spice: 0 },
      { name: 'Bengali Thali', description: 'Rice, dal, shukto, begun bhaja, fish or paneer curry and chutney on a banana leaf.', price: 545, image: '1625398407796-82650a8c135f', isVeg: false, spice: 1, featured: true },
    ],
  },
  {
    name: 'Breads',
    description: 'From the tandoor, to your table in under a minute.',
    items: [
      { name: 'Butter Naan', description: 'Leavened, blistered, brushed with butter.', price: 60, image: '1567337710282-00832b415979', isVeg: true },
      { name: 'Garlic Naan', description: 'Roasted garlic and coriander.', price: 75, isVeg: true },
      { name: 'Laccha Paratha', description: 'Flaky, layered whole-wheat bread.', price: 70, isVeg: true },
    ],
  },
  {
    name: 'Desserts',
    description: 'Something sweet to finish.',
    items: [
      { name: 'Rose Phirni', description: 'Chilled ground-rice pudding, rose, cardamom, fresh berries.', price: 175, image: '1488477181946-6428a0291777', isVeg: true },
      { name: 'Gulab Jamun', description: 'Warm milk dumplings in rose-cardamom syrup.', price: 165, isVeg: true },
      { name: 'Mishti Doi', description: 'Bengali caramelised sweet yoghurt set in clay.', price: 145, isVeg: true },
    ],
  },
  {
    name: 'Drinks',
    description: 'Coolers, lassi and soft drinks.',
    items: [
      { name: 'Kokum Spritz', description: 'Kokum, ginger, lime and soda — our house mocktail.', price: 195, image: '1544145945-f90425340c7e', isVeg: true },
      { name: 'Fresh Lime Soda', description: 'Sweet, salted or mixed.', price: 110, image: '1556679343-c7306c1976bc', isVeg: true },
      { name: 'Mango Lassi', description: 'Alphonso mango, thick yoghurt.', price: 165, isVeg: true },
      { name: 'Masala Chaas', description: 'Spiced buttermilk with roasted cumin.', price: 95, isVeg: true },
      { name: 'Coke', description: '300 ml.', price: 70, isVeg: true },
    ],
  },
];

/** Demo team — same people and numbers as the staff app's demo data. Sign in by OTP to these numbers. */
export const demoStaff = [
  { name: 'Aditi Rao', email: 'aditi@saffron-ember.example', phone: '+919830010001', role: 'admin', isActive: true },
  { name: 'Kabir Mehta', email: 'kabir@saffron-ember.example', phone: '+919830010002', role: 'manager', isActive: true },
  { name: 'Nisha Paul', email: 'nisha@saffron-ember.example', phone: '+919830010003', role: 'reception', isActive: true },
  { name: 'Arjun Sen', email: 'arjun@saffron-ember.example', phone: '+919830010004', role: 'waiter', isActive: true },
  { name: 'Chef Imran', email: 'imran@saffron-ember.example', phone: '+919830010006', role: 'kitchen', isActive: true },
  { name: 'Rohit Bose', email: 'rohit@saffron-ember.example', phone: '+919830010007', role: 'kitchen', isActive: false },
] as const;
