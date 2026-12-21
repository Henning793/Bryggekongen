export interface Malt {
  name: string;
  ebc: number | null;
  /** Mengde i kg (havregryn o.l. i gram regnes om til kg). */
  kg: number;
}

export interface HopAddition {
  name: string;
  /** Alfasyre i prosent. Tom for tilsetninger som ikke er humle (Protafloc, gjærnæring, antiskum). */
  alpha: number | null;
  grams: number;
  /** Minutter før kokens slutt. */
  minutes: number;
}

export interface DryHop {
  day: number;
  name: string;
  grams: number;
}

export interface Recipe {
  batchLiters: number;
  malts: Malt[];
  yeast: string;
  mashWater: number | null;
  spargeWater: number | null;
  totalWater: number | null;
  mashTemp: number | null;
  mashMinutes: number | null;
  spargeTemp: number | null;
  spargeMinutes: number | null;
  boilMinutes: number;
  hops: HopAddition[];
  dryHops: DryHop[];
  fermTemp: number | null;
  fermDays: number | null;
  primingGramsPerLiter: number | null;
  notes: string;
}

export type GravityKind = 'OG' | 'SG' | 'FG';

export interface GravityReading {
  id: string;
  date: string; // YYYY-MM-DD
  label: string; // f.eks. "Før kok", "Tørrhumling", "Tapping"
  kind: GravityKind;
  /** Egenvekt som 1056 (ikke 1.056). */
  value: number;
}

export interface LogEntry {
  /** Unik nøkkel for steget, f.eks. "mash", "hop-0". */
  step: string;
  label: string;
  at: string | null; // ISO-tidspunkt
  note: string;
}

export interface Rating {
  id: string;
  date: string; // YYYY-MM-DD
  stars: number; // 1–5
  text: string;
  by: string; // navn eller e-post
}

export interface Beer {
  id: string;
  name: string;
  style: string;
  description: string;
  updatedAt: string;
  deleted: boolean;
  dirty: number; // 1 = ikke synket
}

export interface Brew {
  id: string;
  beerId: string;
  number: number;
  date: string; // bryggedato YYYY-MM-DD
  startTime: string; // HH:MM
  copiedFrom: string | null;
  recipe: Recipe;
  log: LogEntry[];
  gravity: GravityReading[];
  ratings: Rating[];
  bottledLiters: number | null;
  updatedAt: string;
  deleted: boolean;
  dirty: number;
}
