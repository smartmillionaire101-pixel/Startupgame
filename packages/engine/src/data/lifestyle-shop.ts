/**
 * The lifestyle shop (Wave 5): furniture for your apartment and a car.
 *
 * Furniture comes in 21 slots (Wave 6; nine in Wave 5) and three quality
 * tiers (a fourth, Designer, for the luxe slots with DESIGNER_LUXURY_NOTE); one item per slot, sold by furniture or appliance showrooms.
 * Prices are in cost-of-living units (one adult's monthly living costs in
 * that city), so a sofa is the same effort to buy everywhere. Cars are priced
 * in cost-of-living units too, scaled per market: a car costs many more
 * months of living in Freetown than in London. Names are local flavour, never
 * real brands.
 */
import type { MarketId } from './markets.js';

export type FurnitureSlot =
  | 'sofa'
  | 'bed'
  | 'desk'
  | 'tv'
  | 'plants'
  | 'art'
  | 'kitchen'
  | 'sound'
  | 'gaming'
  // Wave 6: the rest of a home.
  | 'fridge'
  | 'washer'
  | 'cooling'
  | 'power'
  | 'lights'
  | 'rug'
  | 'dining'
  | 'wardrobe'
  | 'books'
  | 'coffee'
  | 'wifi'
  | 'laptop'
  // Round 7 (GAMEPLAY_NOTE): the bathroom and the hallway.
  | 'towels'
  | 'bathmat'
  | 'cabinet'
  | 'hamper'
  | 'bathplant'
  | 'shoes'
  | 'coats'
  | 'console'
  | 'hallmirror'
  | 'runner';

/**
 * Round 7 (player feedback: "nothing to buy for the bathroom or the hall"):
 * things for the bathroom and the hallway. Sold only in worlds with
 * GAMEPLAY_NOTE (`roomSlotOn`); every other world's catalogue, comfort and
 * commands are exactly as before.
 */
export const BATHROOM_SLOTS = ['towels', 'bathmat', 'cabinet', 'hamper', 'bathplant'] as const;
export const HALLWAY_SLOTS = ['shoes', 'coats', 'console', 'hallmirror', 'runner'] as const;
export const ROOM_SLOTS: readonly FurnitureSlot[] = [...BATHROOM_SLOTS, ...HALLWAY_SLOTS];
/** A bathroom or hallway slot (sold from GAMEPLAY_NOTE on). */
export const isRoomSlot = (slot: string): boolean =>
  (ROOM_SLOTS as readonly string[]).includes(slot);

export const FURNITURE_SLOTS: readonly FurnitureSlot[] = [
  'sofa',
  'bed',
  'desk',
  'tv',
  'plants',
  'art',
  'kitchen',
  'sound',
  'gaming',
  'fridge',
  'washer',
  'cooling',
  'power',
  'lights',
  'rug',
  'dining',
  'wardrobe',
  'books',
  'coffee',
  'wifi',
  'laptop',
  ...ROOM_SLOTS,
];

/**
 * Wave 6: which business kinds sell each slot (you buy in their showroom).
 * Furniture stores sell furniture and decor; appliance and electronics
 * stores sell appliances and electronics.
 */
const FURNITURE_STORE = ['furniture-store'] as const;
const APPLIANCE_STORE = ['appliance-store', 'electronics'] as const;
export const SHOP_KINDS_FOR_SLOT: Record<FurnitureSlot, readonly string[]> = {
  sofa: FURNITURE_STORE,
  bed: FURNITURE_STORE,
  desk: FURNITURE_STORE,
  plants: FURNITURE_STORE,
  art: FURNITURE_STORE,
  rug: FURNITURE_STORE,
  dining: FURNITURE_STORE,
  wardrobe: FURNITURE_STORE,
  books: FURNITURE_STORE,
  lights: FURNITURE_STORE,
  tv: APPLIANCE_STORE,
  kitchen: APPLIANCE_STORE,
  sound: APPLIANCE_STORE,
  gaming: APPLIANCE_STORE,
  fridge: APPLIANCE_STORE,
  washer: APPLIANCE_STORE,
  cooling: APPLIANCE_STORE,
  power: APPLIANCE_STORE,
  coffee: APPLIANCE_STORE,
  wifi: APPLIANCE_STORE,
  laptop: APPLIANCE_STORE,
  towels: FURNITURE_STORE,
  bathmat: FURNITURE_STORE,
  cabinet: FURNITURE_STORE,
  hamper: FURNITURE_STORE,
  bathplant: FURNITURE_STORE,
  shoes: FURNITURE_STORE,
  coats: FURNITURE_STORE,
  console: FURNITURE_STORE,
  hallmirror: FURNITURE_STORE,
  runner: FURNITURE_STORE,
};

/** Wave 6: business kinds that sell cars (`car-dealership` is the Wave 5 name). */
export const CAR_SHOP_KINDS: readonly string[] = ['car-dealer', 'car-dealership'];

/**
 * The slots a business kind sells, or 'cars', or null (not a showroom).
 * `rooms`: round 7's bathroom and hallway things too (GAMEPLAY_NOTE).
 */
export function shopSells(
  kind: string,
  rooms = true,
): { slots: FurnitureSlot[] } | { cars: true } | null {
  if (CAR_SHOP_KINDS.includes(kind)) return { cars: true };
  const slots = FURNITURE_SLOTS.filter(
    (s) => SHOP_KINDS_FOR_SLOT[s].includes(kind) && (rooms || !isRoomSlot(s)),
  );
  return slots.length ? { slots } : null;
}

type Tier = 1 | 2 | 3 | 4;

/**
 * Designer luxury (DESIGNER_LUXURY_NOTE): a fourth tier, "Designer", for the
 * slots that make a room read as luxurious (velvet, marble, brass,
 * chandeliers, statement art). Sold only in worlds with the note
 * (shop.ts `furnitureIn`); every other world's catalogue is exactly as before.
 */
export const LUXE_SLOTS: readonly FurnitureSlot[] = [
  'sofa',
  'bed',
  'dining',
  'lights',
  'art',
  'rug',
  'plants',
  'wardrobe',
  'tv',
  'desk',
  'books',
  'sound',
];
export const isLuxeSlot = (slot: string): boolean =>
  (LUXE_SLOTS as readonly string[]).includes(slot);
/** The top tier a slot comes in (4 for the luxe slots). */
export const topTierOf = (slot: string): number => (isLuxeSlot(slot) ? 4 : 3);

/** Tier 4's names (translatable). */
const LUXE_LABELS: Partial<Record<FurnitureSlot, string>> = {
  sofa: 'Deep-buttoned velvet Chesterfield',
  bed: 'Four-poster bed, upholstered headboard',
  dining: 'Marble dining table, velvet chairs',
  lights: 'Crystal chandelier',
  art: 'Gallery wall of framed originals',
  rug: 'Antique silk rug',
  plants: 'Statement palms in stone urns',
  wardrobe: 'Bespoke dressing room',
  tv: 'Home cinema in a lacquered cabinet',
  desk: 'Leather-topped partners desk',
  books: 'Panelled library with a ladder',
  sound: 'Hand-built valve hi-fi',
};

export interface FurnitureItem {
  /** `${slot}-${tier}`, e.g. 'sofa-2'. */
  id: string;
  slot: FurnitureSlot;
  tier: Tier;
  /** Translatable. */
  label: string;
  priceCol: number;
  /** Comfort points (adds up across slots; see `comfortOf`). */
  comfort: number;
}

/** Labels per slot and tier (basic, good, luxury), and the price of the basic one. */
const FURNITURE_SPEC: Record<
  FurnitureSlot,
  { labels: [string, string, string]; priceCol: number }
> = {
  sofa: {
    labels: ['Second-hand sofa', 'Comfy fabric sofa', 'Designer leather sofa'],
    priceCol: 0.25,
  },
  bed: {
    labels: ['Simple bed frame', 'Queen bed and good mattress', 'King bed, hotel linen'],
    priceCol: 0.3,
  },
  desk: {
    labels: ['Folding desk', 'Solid wood desk and chair', 'Standing desk, ergonomic chair'],
    priceCol: 0.15,
  },
  tv: { labels: ['Small TV', 'Big smart TV', 'Home cinema screen'], priceCol: 0.2 },
  plants: { labels: ['A few pot plants', 'Indoor jungle', 'Designer planters'], priceCol: 0.04 },
  art: { labels: ['Posters', 'Prints by local artists', 'An original painting'], priceCol: 0.05 },
  kitchen: {
    labels: ['Pots and a hotplate', 'Fitted kitchen kit', 'Chef’s kitchen'],
    priceCol: 0.25,
  },
  sound: { labels: ['Bluetooth speaker', 'Hi-fi system', 'Studio monitors'], priceCol: 0.08 },
  gaming: {
    labels: ['Second-hand console', 'New console and a big chair', 'Gaming PC rig'],
    priceCol: 0.2,
  },
  fridge: { labels: ['Small fridge', 'Fridge-freezer', 'Big double-door fridge'], priceCol: 0.2 },
  washer: {
    labels: ['Twin-tub washer', 'Front-loading washing machine', 'Washer-dryer'],
    priceCol: 0.2,
  },
  cooling: { labels: ['Standing fan', 'Air conditioner', 'Quiet inverter AC'], priceCol: 0.1 },
  power: {
    labels: ['Small petrol generator', 'Inverter and batteries', 'Rooftop solar with storage'],
    priceCol: 0.25,
  },
  lights: { labels: ['Bare bulbs', 'Warm lamps', 'Smart lighting'], priceCol: 0.04 },
  rug: { labels: ['Woven mat', 'Thick wool rug', 'Hand-knotted rug'], priceCol: 0.05 },
  dining: {
    labels: ['Small table and stools', 'Dining table for six', 'Hardwood dining set'],
    priceCol: 0.15,
  },
  wardrobe: {
    labels: ['Clothes rail', 'Wooden wardrobe', 'Walk-in wardrobe fit-out'],
    priceCol: 0.1,
  },
  books: { labels: ['A shelf of books', 'Full bookcase', 'Library wall'], priceCol: 0.04 },
  coffee: {
    labels: ['Kettle and a cafetière', 'Espresso machine', 'Barista coffee bar'],
    priceCol: 0.04,
  },
  wifi: {
    labels: ['Mobile hotspot', 'Home fibre router', 'Mesh Wi-Fi everywhere'],
    priceCol: 0.04,
  },
  laptop: { labels: ['Refurbished laptop', 'New work laptop', 'Top-spec laptop'], priceCol: 0.25 },
  // Round 7: the bathroom.
  towels: { labels: ['Towel hooks', 'Chrome towel rail', 'Heated towel rail'], priceCol: 0.03 },
  bathmat: {
    labels: ['Cotton bath mat', 'Memory-foam bath mat', 'Teak duckboard mat'],
    priceCol: 0.02,
  },
  cabinet: {
    labels: ['Mirror over the sink', 'Mirrored bathroom cabinet', 'Lit vanity cabinet'],
    priceCol: 0.06,
  },
  hamper: {
    labels: ['Laundry bag', 'Wicker laundry basket', 'Two-section laundry hamper'],
    priceCol: 0.02,
  },
  bathplant: {
    labels: ['Small bathroom fern', 'Trailing pothos', 'Bathroom orchid stand'],
    priceCol: 0.02,
  },
  // Round 7: the hallway.
  shoes: { labels: ['Shoe tray', 'Wooden shoe rack', 'Shoe bench with storage'], priceCol: 0.03 },
  coats: { labels: ['Coat stand', 'Coat stand and umbrella pot', 'Oak hall tree'], priceCol: 0.03 },
  console: { labels: ['Narrow hall shelf', 'Console table', 'Marble-top console'], priceCol: 0.06 },
  hallmirror: {
    labels: ['Round hall mirror', 'Full-length mirror', 'Gilded hall mirror'],
    priceCol: 0.04,
  },
  runner: { labels: ['Jute runner', 'Patterned runner rug', 'Hand-woven runner'], priceCol: 0.03 },
};

/**
 * Wave 6: power is named locally (a generator where the grid is patchy,
 * batteries or solar elsewhere). Per market, per tier.
 */
const LOCAL_POWER: Partial<Record<MarketId, [string, string, string]>> = {
  london: ['Plug-in battery pack', 'Home battery', 'Rooftop solar with storage'],
  'san-francisco': ['Portable power station', 'Home battery backup', 'Rooftop solar with storage'],
  dubai: ['Portable power station', 'Home battery backup', 'Rooftop solar with storage'],
  lagos: ['"I better pass my neighbour" generator', 'Inverter and batteries', 'Solar and inverter'],
  freetown: ['Small petrol generator', 'Inverter and batteries', 'Rooftop solar with storage'],
  johannesburg: ['Load-shedding inverter', 'Inverter and lithium batteries', 'Solar and batteries'],
};

/** Price multiple per tier (basic, good, luxury, designer). */
const TIER_PRICE: Record<Tier, number> = { 1: 1, 2: 3, 3: 8, 4: 14 };

export const FURNITURE: FurnitureItem[] = FURNITURE_SLOTS.flatMap((slot) =>
  ([1, 2, 3, 4] as Tier[])
    .filter((tier) => tier < 4 || isLuxeSlot(slot))
    .map((tier) => ({
      id: `${slot}-${tier}`,
      slot,
      tier,
      label: tier === 4 ? LUXE_LABELS[slot]! : FURNITURE_SPEC[slot].labels[tier - 1]!,
      priceCol: Math.round(FURNITURE_SPEC[slot].priceCol * TIER_PRICE[tier] * 1000) / 1000,
      comfort: tier,
    })),
);

const FURNITURE_BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));
export const furnitureItem = (id: string) => FURNITURE_BY_ID.get(id);

/** An item's label in a city (Wave 6: power is named locally). */
export function furnitureLabel(f: FurnitureItem, market: MarketId): string {
  if (f.slot === 'power' && f.tier <= 3) return LOCAL_POWER[market]?.[f.tier - 1] ?? f.label;
  return f.label;
}

/**
 * Most comfort points a home can have (luxury in every slot). Comfort is a
 * share of this, so the best home gives the same energy however many slots
 * there are (`MAX_COMFORT_ENERGY`). Round 7's bathroom and hallway slots
 * aren't counted (worlds before it keep their comfort): their things add
 * comfort on top, and comfort is capped at 100 (shop.ts `comfortOf`).
 */
export const MAX_COMFORT_POINTS = (FURNITURE_SLOTS.length - ROOM_SLOTS.length) * 3;

// ---------------------------------------------------------------- Cars

export type CarModelId =
  'motorbike' | 'hatchback' | 'ride-hail-sedan' | 'city-suv' | 'electric' | 'luxury';

export const CAR_MODEL_IDS: readonly CarModelId[] = [
  'motorbike',
  'hatchback',
  'ride-hail-sedan',
  'city-suv',
  'electric',
  'luxury',
];

interface CarBase {
  /** Price in cost-of-living units in a rich market (scaled by CAR_PRICE_FACTOR). */
  priceCol: number;
  /** Monthly fuel, insurance and upkeep in COL units (scaled by CAR_RUNNING_FACTOR). */
  runningCol: number;
  /** Status points shown on your profile. */
  status: number;
}

const CAR_BASE: Record<CarModelId, CarBase> = {
  motorbike: { priceCol: 1.2, runningCol: 0.03, status: 2 },
  hatchback: { priceCol: 4, runningCol: 0.07, status: 4 },
  'ride-hail-sedan': { priceCol: 6, runningCol: 0.09, status: 5 },
  'city-suv': { priceCol: 9, runningCol: 0.13, status: 8 },
  electric: { priceCol: 11, runningCol: 0.05, status: 9 },
  luxury: { priceCol: 22, runningCol: 0.22, status: 15 },
};

/** Cars cost more months of living where living is cheap. */
const CAR_PRICE_FACTOR: Record<MarketId, number> = {
  london: 1,
  'san-francisco': 1,
  dubai: 0.8,
  johannesburg: 1.6,
  cairo: 2.2,
  lagos: 2.4,
  nairobi: 2.2,
  accra: 2.3,
  kigali: 2.4,
  freetown: 2.6,
};

const CAR_RUNNING_FACTOR: Record<MarketId, number> = {
  london: 1,
  'san-francisco': 1,
  dubai: 0.7,
  johannesburg: 1.3,
  cairo: 1.2,
  lagos: 1.6,
  nairobi: 1.5,
  accra: 1.5,
  kigali: 1.6,
  freetown: 1.8,
};

/** Local names per market (no real brands). */
const CAR_NAMES: Record<MarketId, Record<CarModelId, string>> = {
  london: {
    motorbike: 'Courier scooter',
    hatchback: 'Thames runabout hatchback',
    'ride-hail-sedan': 'Minicab saloon',
    'city-suv': 'Chelsea tractor SUV',
    electric: 'Ultra-low-emission electric',
    luxury: 'Mayfair grand tourer',
  },
  lagos: {
    motorbike: 'Okada motorbike',
    hatchback: 'Tokunbo hatchback',
    'ride-hail-sedan': 'Ride-hail saloon',
    'city-suv': 'Lekki jeep',
    electric: 'Solar-charged electric',
    luxury: 'Banana Island land cruiser',
  },
  nairobi: {
    motorbike: 'Boda boda motorbike',
    hatchback: 'Mitumba hatchback',
    'ride-hail-sedan': 'Ride-hail saloon',
    'city-suv': 'Safari-ready SUV',
    electric: 'Green-line electric',
    luxury: 'Muthaiga luxury saloon',
  },
  accra: {
    motorbike: 'Okada motorbike',
    hatchback: 'Home-used hatchback',
    'ride-hail-sedan': 'Ride-hail saloon',
    'city-suv': 'East Legon SUV',
    electric: 'Coastal electric',
    luxury: 'Trasacco luxury cruiser',
  },
  freetown: {
    motorbike: 'Okada motorbike',
    hatchback: 'Used hatchback',
    'ride-hail-sedan': 'Poda-poda-proof saloon',
    'city-suv': 'Hill Station jeep',
    electric: 'Peninsula electric',
    luxury: 'Aberdeen luxury cruiser',
  },
  kigali: {
    motorbike: 'Moto taxi bike',
    hatchback: 'Hills hatchback',
    'ride-hail-sedan': 'Ride-hail saloon',
    'city-suv': 'Thousand-hills SUV',
    electric: 'Kigali e-car',
    luxury: 'Nyarutarama luxury saloon',
  },
  johannesburg: {
    motorbike: 'Delivery scooter',
    hatchback: 'Jozi city hatch',
    'ride-hail-sedan': 'Ride-hail sedan',
    'city-suv': 'Highveld SUV',
    electric: 'Solar-age electric',
    luxury: 'Sandton sports saloon',
  },
  cairo: {
    motorbike: 'Delivery scooter',
    hatchback: 'Nile city hatchback',
    'ride-hail-sedan': 'Ride-hail sedan',
    'city-suv': 'Desert-road SUV',
    electric: 'New Capital electric',
    luxury: 'Zamalek luxury saloon',
  },
  dubai: {
    motorbike: 'Delivery bike',
    hatchback: 'Compact hatchback',
    'ride-hail-sedan': 'Ride-hail sedan',
    'city-suv': 'Dune-bashing SUV',
    electric: 'Smart-city electric',
    luxury: 'Palm supercar',
  },
  'san-francisco': {
    motorbike: 'City scooter',
    hatchback: 'Bay Area hatchback',
    'ride-hail-sedan': 'Rideshare sedan',
    'city-suv': 'Weekend Tahoe SUV',
    electric: 'Valley electric',
    luxury: 'Pacific Heights roadster',
  },
};

export interface CarModel {
  id: CarModelId;
  /** Translatable. */
  label: string;
  priceCol: number;
  runningCol: number;
  status: number;
}

/** The car catalogue for a market, in that market's cost-of-living units. */
export function carsFor(market: MarketId): CarModel[] {
  return CAR_MODEL_IDS.map((id) => ({
    id,
    label: CAR_NAMES[market]?.[id] ?? id,
    priceCol: Math.round(CAR_BASE[id].priceCol * (CAR_PRICE_FACTOR[market] ?? 1) * 100) / 100,
    runningCol:
      Math.round(CAR_BASE[id].runningCol * (CAR_RUNNING_FACTOR[market] ?? 1) * 1000) / 1000,
    status: CAR_BASE[id].status,
  }));
}

export const carModel = (market: MarketId, id: string): CarModel | undefined =>
  carsFor(market).find((c) => c.id === id);

/** Share of the price you get back when replacing furniture or a car. */
export const SELL_BACK = { furniture: 0.4, car: 0.5 } as const;
