export type NavScreen = 'home' | 'brew' | 'beans' | 'origins' | 'visit';

export type OfferingCategory =
  | 'Pour-Over Bar'
  | 'Espresso Bar'
  | 'Cold Extraction'
  | 'Bakery & Provisions'
  | 'Single Origin'
  | 'Roast Blends';

export interface SizeOption {
  id: string;
  label: string;
  sublabel: string;
  priceDelta: number;
}

export interface PrepOption {
  id: string;
  label: string;
}

export interface AddOnOption {
  id: string;
  label: string;
  price: number;
}

export interface BrewSpec {
  dose: string;
  water: string;
  temp: string;
  time: string;
}

export interface CoffeeProduct {
  id: string;
  name: string;
  kind: 'brew' | 'bean';
  category: OfferingCategory;
  origin: string;
  region: string;
  process: string;
  elevation: string;
  varietal: string;
  tastingNotes: [string, string, string];
  roastLevel: 1 | 2 | 3 | 4 | 5;
  roastLabel: string;
  basePrice: number;
  defaultUnit: string;
  image: string;
  featured?: boolean;
  initialStock: number;
  description: string;
  brewSpec: BrewSpec;
  sizeOptions: SizeOption[];
  prepLabel: string;
  prepOptions: PrepOption[];
  addOns: AddOnOption[];
}

export interface OriginStory {
  id: string;
  farmName: string;
  country: string;
  region: string;
  elevation: string;
  harvestWindow: string;
  varietal: string;
  process: string;
  producerNote: string;
  cuppingProfile: string;
  image: string;
  linkedProductId: string;
}

export interface BrewMethodPreset {
  id: string;
  name: string;
  ratio: number;
  defaultDose: number;
  minDose: number;
  maxDose: number;
  tempCelsius: number;
  bloomRatio: number;
  targetTime: string;
  grindSetting: string;
  notes: string;
}

export interface CafeLocation {
  id: string;
  name: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  hoursWeekday: string;
  hoursWeekend: string;
  phone: string;
  highlights: string[];
}

export const HERO_IMAGE = '/src/assets/images/hero_pour_over_1795628523481.jpg';
export const ROASTERY_IMAGE = '/src/assets/images/coffee_origin_roast_1795628525643.jpg';
export const PASTRY_IMAGE = '/src/assets/images/cafe_pastry_counter_1795628740261.jpg';

export const CAFE_LOCATIONS: CafeLocation[] = [
  {
    id: 'valencia',
    name: 'Valencia Street Roastery & Bar',
    neighborhood: 'Mission District, San Francisco',
    address: '412 Valencia Street, San Francisco, CA 94103',
    lat: 37.7662,
    lng: -122.4219,
    hoursWeekday: 'Mon – Fri · 7:00 AM – 4:30 PM',
    hoursWeekend: 'Sat – Sun · 7:30 AM – 5:00 PM',
    phone: '(415) 555-0142',
    highlights: [
      'Cast-iron Giesen W15 drum roaster on site',
      'Hand-poured stoneware V60 & tasting counter',
      'Morning laminated pastries baked at 6:30 AM',
    ],
  },
  {
    id: 'embarcadero',
    name: 'Ferry Terminal Espresso Kiosk',
    neighborhood: 'Embarcadero Waterfront',
    address: 'Pier 1 Promenade, Suite B, San Francisco, CA 94111',
    lat: 37.7966,
    lng: -122.3935,
    hoursWeekday: 'Mon – Fri · 6:30 AM – 3:00 PM',
    hoursWeekend: 'Sat – Sun · 8:00 AM – 3:30 PM',
    phone: '(415) 555-0188',
    highlights: [
      'Express mobile pickup window',
      'Freshly stocked 250g whole-bean cellar',
      'Cold extraction & seasonal espresso bar',
    ],
  },
];

export const COFFEE_CATALOG: CoffeeProduct[] = [
  {
    id: 'ethiopia-gedeb-v60',
    name: 'Ethiopia Gedeb V60 Pour-Over',
    kind: 'brew',
    category: 'Pour-Over Bar',
    origin: 'Ethiopia',
    region: 'Gedeb, Yirgacheffe',
    process: 'Washed',
    elevation: '2,100m',
    varietal: 'Heirloom',
    tastingNotes: ['White Jasmine', 'Bergamot', 'Wild Honey'],
    roastLevel: 2,
    roastLabel: 'Light-Medium',
    basePrice: 6.5,
    defaultUnit: '10oz Ceramic Carafe',
    image: '/src/assets/images/hero_pour_over_1795628523481.jpg',
    featured: true,
    initialStock: 40,
    description:
      'Hand-poured to order through stoneware V60 cones in three measured pulses. Bright floral aromatics lift a silky stone-fruit sweetness that lingers cleanly as it cools.',
    brewSpec: {
      dose: '18g',
      water: '288ml',
      temp: '93°C',
      time: '3m 10s',
    },
    sizeOptions: [
      { id: '10oz', label: '10oz Carafe', sublabel: 'Single ceramic serve', priceDelta: 0 },
      { id: '16oz', label: '16oz Share Carafe', sublabel: 'Two stoneware cups', priceDelta: 3.5 },
    ],
    prepLabel: 'Serving Temperature',
    prepOptions: [
      { id: 'hot', label: 'Served Hot in Stoneware' },
      { id: 'flash-iced', label: 'Japanese Flash-Chilled' },
    ],
    addOns: [
      { id: 'raw-honey', label: 'Wildflower Honey Dropper', price: 0.75 },
      { id: 'oat-side', label: 'Steamed Oat Milk Side', price: 0.75 },
    ],
  },
  {
    id: 'velvet-oat-flat-white',
    name: 'Caramelized Oat Flat White',
    kind: 'brew',
    category: 'Espresso Bar',
    origin: 'Colombia & Brazil',
    region: 'Huila · Mogiana',
    process: 'Washed & Pulped Natural',
    elevation: '1,650m',
    varietal: 'Caturra · Bourbon',
    tastingNotes: ['Toasted Hazelnut', 'Muscovado', 'Cocoa Butter'],
    roastLevel: 3,
    roastLabel: 'Medium',
    basePrice: 5.75,
    defaultUnit: '8oz Stoneware',
    image: '/src/assets/images/coffee_latte_craft_1795628524947.jpg',
    featured: true,
    initialStock: 60,
    description:
      'A double ristretto pulled from our house Hearth Espresso blend, folded into textured microfoam for a velvety, naturally sweet morning cup.',
    brewSpec: {
      dose: '19g',
      water: '36ml',
      temp: '93.5°C',
      time: '29s',
    },
    sizeOptions: [
      { id: '6oz', label: '6oz Cortado', sublabel: 'Balanced espresso forward', priceDelta: -0.5 },
      { id: '8oz', label: '8oz Flat White', sublabel: 'Signature microfoam', priceDelta: 0 },
      { id: '12oz', label: '12oz Latte', sublabel: 'Extra steamed milk', priceDelta: 1.0 },
    ],
    prepLabel: 'Milk Selection',
    prepOptions: [
      { id: 'oat', label: 'Barista Oat Milk' },
      { id: 'whole', label: 'Organic Jersey Whole Milk' },
      { id: 'almond', label: 'House-Pressed Almond' },
    ],
    addOns: [
      { id: 'extra-shot', label: 'Extra Espresso Shot', price: 1.5 },
      { id: 'raw-cane', label: 'Demerara Cane Reduction', price: 0.5 },
      { id: 'cardamom', label: 'Freshly Crushed Cardamom', price: 0.5 },
    ],
  },
  {
    id: 'kyoto-amber-cold-brew',
    name: 'Amber Cream Cold Extraction',
    kind: 'brew',
    category: 'Cold Extraction',
    origin: 'Guatemala',
    region: 'Huehuetenango',
    process: 'Washed',
    elevation: '1,850m',
    varietal: 'Bourbon',
    tastingNotes: ['Dark Caramel', 'Blood Orange', 'Cacao Nib'],
    roastLevel: 3,
    roastLabel: 'Medium',
    basePrice: 6.25,
    defaultUnit: '12oz Faceted Glass',
    image: '/src/assets/images/coffee_cold_brew_1795628525221.jpg',
    featured: true,
    initialStock: 35,
    description:
      'Slow-steeped for eighteen hours in cold filtered water, finished over hand-cut crystal ice with a gentle ribbon of lightly sweetened oat cream.',
    brewSpec: {
      dose: '110g',
      water: '1,000ml',
      temp: '4°C',
      time: '18h Steep',
    },
    sizeOptions: [
      { id: '12oz', label: '12oz Glass', sublabel: 'Standard slow steep', priceDelta: 0 },
      { id: '16oz', label: '16oz Tall Glass', sublabel: 'Extended pour', priceDelta: 1.25 },
    ],
    prepLabel: 'Cream Finish',
    prepOptions: [
      { id: 'oat-swirl', label: 'Lightly Sweetened Oat Cream' },
      { id: 'black', label: 'Pure Black Extraction' },
    ],
    addOns: [
      { id: 'vanilla-bean', label: 'Madagascar Vanilla Bean', price: 0.75 },
      { id: 'espresso-float', label: 'Chilled Espresso Float', price: 1.5 },
    ],
  },
  {
    id: 'cardamom-morning-pastry-plate',
    name: 'Cardamom Knot & Almond Croissant',
    kind: 'brew',
    category: 'Bakery & Provisions',
    origin: 'In-House Bakery',
    region: 'Valencia Street Oven',
    process: '48-Hour Laminated',
    elevation: 'Cultured Butter',
    varietal: 'Heirloom Wheat',
    tastingNotes: ['Fresh Cardamom', 'Toasted Almond', 'Brown Butter'],
    roastLevel: 3,
    roastLabel: 'Golden Bake',
    basePrice: 6.0,
    defaultUnit: 'Warm Stoneware Plate',
    image: '/src/assets/images/cafe_pastry_counter_1795628740261.jpg',
    featured: true,
    initialStock: 24,
    description:
      'Laminated over forty-eight hours with cultured Normandy butter and freshly milled green cardamom, baked golden each morning to pair with filter coffee or espresso.',
    brewSpec: {
      dose: '135g',
      water: '48h Proof',
      temp: '205°C',
      time: '18m Bake',
    },
    sizeOptions: [
      { id: 'cardamom-knot', label: 'Cardamom Morning Knot', sublabel: 'Single warm pastry', priceDelta: 0 },
      { id: 'almond-croissant', label: 'Brown Butter Almond Croissant', sublabel: 'Frangipane filled', priceDelta: 0.5 },
      { id: 'pairing-duo', label: 'Morning Pastry Duo', sublabel: 'One of each on stoneware', priceDelta: 5.5 },
    ],
    prepLabel: 'Warming Preference',
    prepOptions: [
      { id: 'warmed', label: 'Oven-Warmed to Order' },
      { id: 'ambient', label: 'Counter Temperature (Crisp)' },
    ],
    addOns: [
      { id: 'cultured-butter', label: 'Whipped Sea-Salt Butter', price: 1.0 },
      { id: 'espresso-side', label: 'Single Espresso Pairing', price: 3.25 },
    ],
  },
  {
    id: 'yirgacheffe-chelbesa-beans',
    name: 'Ethiopia Yirgacheffe Chelbesa',
    kind: 'bean',
    category: 'Single Origin',
    origin: 'Ethiopia',
    region: 'Gedeb District',
    process: 'Washed · Raised Beds',
    elevation: '2,150m',
    varietal: 'Ethiopian Heirloom',
    tastingNotes: ['White Peach', 'Earl Grey', 'Lemon Blossom'],
    roastLevel: 2,
    roastLabel: 'Light-Medium',
    basePrice: 21.0,
    defaultUnit: '250g Whole Bean',
    image: '/src/assets/images/coffee_bag_ethiopia_1795628524635.jpg',
    featured: true,
    initialStock: 18,
    description:
      'Grown under native shade canopy in high-altitude Gedeb soils. Roasted light to preserve delicate bergamot aromatics and crystalline acidity.',
    brewSpec: {
      dose: '16g',
      water: '256ml',
      temp: '94°C',
      time: '2m 55s',
    },
    sizeOptions: [
      { id: '250g', label: '250g Pouch', sublabel: 'Approx. 15 pour-overs', priceDelta: 0 },
      { id: '500g', label: '500g Roaster Bag', sublabel: 'Approx. 30 pour-overs', priceDelta: 17.0 },
      { id: '1kg', label: '1kg Sanctuary Tin', sublabel: 'Refillable cellar reserve', priceDelta: 46.0 },
    ],
    prepLabel: 'Grind Profile',
    prepOptions: [
      { id: 'whole', label: 'Whole Bean (Recommended)' },
      { id: 'v60', label: 'Pour-Over (V60 / Kalita)' },
      { id: 'chemex', label: 'Chemex Medium-Coarse' },
      { id: 'aeropress', label: 'AeroPress Medium-Fine' },
    ],
    addOns: [
      { id: 'filters', label: '40x Unbleached V60 Filters', price: 4.5 },
      { id: 'tasting-card', label: 'Letterpress Brew Guide Card', price: 0 },
    ],
  },
  {
    id: 'colombia-pink-bourbon-beans',
    name: 'Colombia Huila Pink Bourbon',
    kind: 'bean',
    category: 'Single Origin',
    origin: 'Colombia',
    region: 'Acevedo, Huila',
    process: 'Honey Anaerobic',
    elevation: '1,780m',
    varietal: 'Pink Bourbon',
    tastingNotes: ['Blood Orange', 'Panela Sugar', 'Ripe Fig'],
    roastLevel: 3,
    roastLabel: 'Medium',
    basePrice: 23.0,
    defaultUnit: '250g Whole Bean',
    image: '/src/assets/images/coffee_origin_roast_1795628525643.jpg',
    featured: true,
    initialStock: 12,
    description:
      'A rare Pink Bourbon micro-lot dried slowly on parabolic decks with its golden mucilage intact, yielding syrupy body and luminous citrus sweetness.',
    brewSpec: {
      dose: '18g',
      water: '270ml',
      temp: '92°C',
      time: '3m 05s',
    },
    sizeOptions: [
      { id: '250g', label: '250g Pouch', sublabel: 'Micro-lot allocation', priceDelta: 0 },
      { id: '500g', label: '500g Roaster Bag', sublabel: 'Double allocation', priceDelta: 19.0 },
    ],
    prepLabel: 'Grind Profile',
    prepOptions: [
      { id: 'whole', label: 'Whole Bean (Recommended)' },
      { id: 'v60', label: 'Pour-Over Fine-Medium' },
      { id: 'espresso', label: 'Espresso Fine' },
      { id: 'french-press', label: 'French Press Coarse' },
    ],
    addOns: [
      { id: 'filters', label: '40x Unbleached V60 Filters', price: 4.5 },
      { id: 'gift-wrap', label: 'Linen Gift Sleeve', price: 3.0 },
    ],
  },
  {
    id: 'hearth-house-espresso-beans',
    name: 'Hearth House Espresso Blend',
    kind: 'bean',
    category: 'Roast Blends',
    origin: 'Colombia & Brazil',
    region: 'Cauca · Sul de Minas',
    process: 'Washed & Natural',
    elevation: '1,450m',
    varietal: 'Castillo · Yellow Bourbon',
    tastingNotes: ['Roasted Almond', 'Dark Caramel', 'Velvet Cocoa'],
    roastLevel: 4,
    roastLabel: 'Medium-Dark',
    basePrice: 18.5,
    defaultUnit: '250g Whole Bean',
    image: '/src/assets/images/coffee_origin_roast_1795628525643.jpg',
    featured: true,
    initialStock: 29,
    description:
      'Our foundational cafe espresso roasted for deep caramelization, thick tiger-striped crema, and effortless balance either black or with steamed milk.',
    brewSpec: {
      dose: '19g',
      water: '38ml',
      temp: '93°C',
      time: '28s',
    },
    sizeOptions: [
      { id: '250g', label: '250g Pouch', sublabel: 'Standard home bag', priceDelta: 0 },
      { id: '500g', label: '500g Roaster Bag', sublabel: 'Everyday espresso', priceDelta: 15.0 },
      { id: '1kg', label: '1kg Sanctuary Tin', sublabel: 'Best value for daily bar', priceDelta: 42.0 },
    ],
    prepLabel: 'Grind Profile',
    prepOptions: [
      { id: 'whole', label: 'Whole Bean (Recommended)' },
      { id: 'espresso', label: 'Home Espresso Machine' },
      { id: 'moka', label: 'Moka Pot Stovetop' },
      { id: 'drip', label: 'Batch Drip Brewer' },
    ],
    addOns: [
      { id: 'gift-wrap', label: 'Linen Gift Sleeve', price: 3.0 },
    ],
  },
];

export const ORIGIN_STORIES: OriginStory[] = [
  {
    id: 'story-gedeb',
    farmName: 'Chelbesa Danche Washing Station',
    country: 'Ethiopia',
    region: 'Gedeb, Yirgacheffe',
    elevation: '2,100m – 2,220m',
    harvestWindow: 'December – February',
    varietal: 'Indigenous Heirloom',
    process: '72-Hour Mountain Spring Washed',
    producerNote:
      'Cultivated by 420 smallholder families beneath native false banana and birbira shade trees, cherries are hand-sorted for peak crimson ripeness before drying for 14 days on bamboo beds.',
    cuppingProfile: '90.25 SCA · White Jasmine · Bergamot Tea · Honeyed Finish',
    image: '/src/assets/images/coffee_bag_ethiopia_1795628524635.jpg',
    linkedProductId: 'yirgacheffe-chelbesa-beans',
  },
  {
    id: 'story-huila',
    farmName: 'Finca El Mirador',
    country: 'Colombia',
    region: 'Acevedo, Southern Huila',
    elevation: '1,780m',
    harvestWindow: 'May – July',
    varietal: 'Pink Bourbon',
    process: 'Red Honey Slow Dry',
    producerNote:
      'Positioned along steep volcanic ridges catching cool Andean crosswinds, Finca El Mirador ferments whole cherries in ceramic vessels for 24 hours before depulping with mucilage intact.',
    cuppingProfile: '89.50 SCA · Blood Orange · Panela Caramel · Ripe Fig',
    image: '/src/assets/images/coffee_origin_roast_1795628525643.jpg',
    linkedProductId: 'colombia-pink-bourbon-beans',
  },
];

export const BREW_METHODS: BrewMethodPreset[] = [
  {
    id: 'v60',
    name: 'V60 Pour-Over',
    ratio: 16,
    defaultDose: 18,
    minDose: 12,
    maxDose: 36,
    tempCelsius: 93,
    bloomRatio: 2.5,
    targetTime: '3m 00s – 3m 20s',
    grindSetting: 'Medium-Fine (Table Salt)',
    notes: 'Swirl gently after the 45-second bloom, then pour in two concentric pulses.',
  },
  {
    id: 'chemex',
    name: 'Chemex Carafe',
    ratio: 16.5,
    defaultDose: 30,
    minDose: 20,
    maxDose: 60,
    tempCelsius: 94,
    bloomRatio: 2.2,
    targetTime: '4m 15s – 4m 45s',
    grindSetting: 'Medium-Coarse (Sea Salt)',
    notes: 'Thick bonded paper filters produce extraordinary clarity for floral washed lots.',
  },
  {
    id: 'aeropress',
    name: 'AeroPress',
    ratio: 14.5,
    defaultDose: 16,
    minDose: 12,
    maxDose: 24,
    tempCelsius: 91,
    bloomRatio: 2,
    targetTime: '2m 00s',
    grindSetting: 'Fine-Medium',
    notes: 'Stir three times at 0:30, attach plunger to create vacuum, and press gently at 1:30.',
  },
  {
    id: 'french-press',
    name: 'French Press',
    ratio: 15,
    defaultDose: 24,
    minDose: 15,
    maxDose: 50,
    tempCelsius: 95,
    bloomRatio: 2,
    targetTime: '4m 30s',
    grindSetting: 'Coarse (Raw Sugar)',
    notes: 'Break the crust at 4:00, skim surface foam, and wait 30 seconds before plunging.',
  },
  {
    id: 'espresso',
    name: 'Double Espresso',
    ratio: 2,
    defaultDose: 19,
    minDose: 16,
    maxDose: 22,
    tempCelsius: 93,
    bloomRatio: 0,
    targetTime: '27s – 31s',
    grindSetting: 'Espresso Fine',
    notes: 'Aim for a 1:2 extraction yield with syrupy hazelnut-colored flow and tight crema.',
  },
];
