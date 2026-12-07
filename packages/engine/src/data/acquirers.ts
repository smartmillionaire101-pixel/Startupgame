/**
 * Who buys startups (founder exits): fictional acquirers only. Every name
 * here is invented for the game and is no real company, brand or parody of
 * one. Big conglomerates (tech groups, retail giants, EV and energy groups),
 * sector strategics (banks, telcos, insurers, logistics and health groups)
 * and private equity, global and per city.
 */
import type { Industry } from './industries.js';
import type { MarketId } from './markets.js';

export type AcquirerKind = 'conglomerate' | 'strategic' | 'pe';

export interface Acquirer {
  id: string;
  name: string;
  kind: AcquirerKind;
  /** What it does, in a few words (shown on the offer). */
  about: string;
  /** Sectors it buys into; a strategic or conglomerate pays a premium for these. */
  sectors: readonly Industry[];
  /** Largest deal it does, US dollars. */
  maxUsd: number;
  /** Cities it buys in (absent: everywhere). */
  markets?: readonly MarketId[];
}

const ALL: readonly Industry[] = [
  'fintech',
  'ecommerce',
  'logistics',
  'healthtech',
  'edtech',
  'saas',
  'agritech',
];

export const ACQUIRERS: readonly Acquirer[] = [
  // ---- global conglomerates
  {
    id: 'halcyon',
    name: 'Halcyon Group',
    kind: 'conglomerate',
    about: 'Global technology group: cloud, devices and payments',
    sectors: ['saas', 'fintech', 'edtech', 'healthtech'],
    maxUsd: 5_000_000_000,
  },
  {
    id: 'marlowe',
    name: 'Marlowe Marketplace',
    kind: 'conglomerate',
    about: 'One of the world’s largest online retailers',
    sectors: ['ecommerce', 'logistics', 'fintech', 'saas'],
    maxUsd: 4_000_000_000,
  },
  {
    id: 'voltara',
    name: 'Voltara Motors',
    kind: 'conglomerate',
    about: 'Electric vehicles, batteries and solar',
    sectors: ['logistics', 'agritech', 'saas'],
    maxUsd: 3_000_000_000,
  },
  {
    id: 'orbis',
    name: 'Orbis Telecom',
    kind: 'strategic',
    about: 'Mobile network and mobile money across three continents',
    sectors: ['fintech', 'edtech', 'healthtech', 'ecommerce'],
    maxUsd: 1_500_000_000,
  },
  {
    id: 'stannard',
    name: 'Stannard & Vale Bank',
    kind: 'strategic',
    about: 'International bank buying payments and lending technology',
    sectors: ['fintech', 'saas'],
    maxUsd: 1_200_000_000,
  },
  {
    id: 'meridia',
    name: 'Meridia Health',
    kind: 'strategic',
    about: 'Hospitals, pharmacies and health insurance',
    sectors: ['healthtech'],
    maxUsd: 900_000_000,
  },
  {
    id: 'cargoline',
    name: 'Cargoline Freight',
    kind: 'strategic',
    about: 'Shipping, ports and last-mile delivery',
    sectors: ['logistics', 'ecommerce', 'agritech'],
    maxUsd: 800_000_000,
  },
  {
    id: 'brightfield',
    name: 'Brightfield Learning',
    kind: 'strategic',
    about: 'Schools, publishing and online courses',
    sectors: ['edtech'],
    maxUsd: 500_000_000,
  },
  {
    id: 'verdance',
    name: 'Verdance Foods',
    kind: 'strategic',
    about: 'Farms, food processing and grocery brands',
    sectors: ['agritech', 'ecommerce', 'logistics'],
    maxUsd: 600_000_000,
  },
  // ---- private equity
  {
    id: 'ironbridge',
    name: 'Ironbridge Partners',
    kind: 'pe',
    about: 'Private equity: buys profitable, growing software and services',
    sectors: ALL,
    maxUsd: 2_000_000_000,
  },
  {
    id: 'kestrel',
    name: 'Kestrel Capital Partners',
    kind: 'pe',
    about: 'Growth buyouts in emerging markets',
    sectors: ALL,
    maxUsd: 600_000_000,
  },
  // ---- city groups
  {
    id: 'adewale',
    name: 'Adewale Consolidated',
    kind: 'conglomerate',
    about: 'Lagos group: cement, banking, telecoms and retail',
    sectors: ['fintech', 'ecommerce', 'logistics', 'agritech'],
    maxUsd: 700_000_000,
    markets: ['lagos', 'accra', 'freetown'],
  },
  {
    id: 'savanna',
    name: 'Savanna Holdings',
    kind: 'conglomerate',
    about: 'East African group: mobile money, farms and insurance',
    sectors: ['fintech', 'agritech', 'healthtech', 'logistics'],
    maxUsd: 500_000_000,
    markets: ['nairobi', 'kigali'],
  },
  {
    id: 'thamesgate',
    name: 'Thamesgate plc',
    kind: 'conglomerate',
    about: 'London-listed group: banking software, retail and media',
    sectors: ['fintech', 'saas', 'ecommerce', 'edtech'],
    maxUsd: 2_500_000_000,
    markets: ['london'],
  },
  {
    id: 'highveld',
    name: 'Highveld Industries',
    kind: 'conglomerate',
    about: 'Mining, retail and financial services',
    sectors: ['fintech', 'logistics', 'ecommerce', 'agritech'],
    maxUsd: 900_000_000,
    markets: ['johannesburg'],
  },
  {
    id: 'nilestar',
    name: 'Nilestar Group',
    kind: 'conglomerate',
    about: 'Construction, telecoms and consumer finance',
    sectors: ['fintech', 'ecommerce', 'edtech', 'healthtech'],
    maxUsd: 800_000_000,
    markets: ['cairo'],
  },
  {
    id: 'qasr',
    name: 'Qasr Ventures Holding',
    kind: 'conglomerate',
    about: 'Gulf group: ports, malls and a sovereign tech arm',
    sectors: ['logistics', 'ecommerce', 'fintech', 'saas', 'healthtech'],
    maxUsd: 3_000_000_000,
    markets: ['dubai'],
  },
  {
    id: 'baylight',
    name: 'Baylight Systems',
    kind: 'conglomerate',
    about: 'Bay Area software giant buying AI and developer tools',
    sectors: ['saas', 'fintech', 'healthtech', 'edtech'],
    maxUsd: 6_000_000_000,
    markets: ['san-francisco'],
  },
];

/** The acquirers active in a city. */
export const acquirersIn = (market: MarketId): Acquirer[] =>
  ACQUIRERS.filter((a) => !a.markets || a.markets.includes(market));
