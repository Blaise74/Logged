/** One point on a dive profile. t is seconds from the start of the dive. */
export interface Sample {
  t: number;
  depth: number; // metres
  temp?: number; // °C
  pressure?: number; // tank pressure, bar
  heartRate?: number;
  ndl?: number; // seconds of no-decompression time left
}

export interface Gas {
  o2: number; // percent
  he: number; // percent
}

export interface Tank {
  sizeL?: number;
  startBar?: number;
  endBar?: number;
  gas?: Gas;
}

export type SourceKind = 'fit' | 'uddf' | 'subsurface' | 'divinglog' | 'manual' | 'buddy';

export interface Dive {
  id: string;
  number?: number;
  start: string; // ISO 8601 with offset, UTC when the file has no zone
  durationSec: number;
  maxDepth: number;
  avgDepth?: number;
  minTemp?: number;
  maxTemp?: number;
  site?: string;
  lat?: number;
  lon?: number;
  buddy?: string;
  notes?: string;
  gases?: Gas[];
  tanks?: Tank[];
  surfaceIntervalSec?: number;
  source: { kind: SourceKind; device?: string; file?: string };
  samples: Sample[];
  species?: string[];
  tags?: string[];
  rating?: number;
  /** Gear kit used on this dive; every item in it gets the dive counted. */
  kitId?: string;
  photos?: DivePhoto[];
  /** Minutes to add to the camera's clock so photos line up with the dive. */
  photoShiftMin?: number;
  voiceNote?: VoiceNote;
  /** Buddies who signed this dive, by scanning codes in Logged. */
  signatures?: Signature[];
  /** Signatures drawn with a finger on this phone, e.g. by a divemaster who doesn't have Logged. */
  handSignatures?: HandSignature[];
  /** The logbook-page details: conditions, tank, operator and so on. */
  log?: LogDetails;
}

/** Everything a paper logbook page holds that the dive computer doesn't record. All optional and editable. */
export interface LogDetails {
  country?: string;
  /** Town or area, e.g. "Brits". */
  area?: string;
  repetitive?: boolean;
  deco?: boolean;
  altitude?: string;
  tankMaterial?: 'Steel' | 'Aluminium';
  weather?: string;
  current?: string;
  surface?: string;
  visibility?: 'Good' | 'Average' | 'Poor';
  /** Visibility in metres, as written ("15", "20+"). */
  visibilityM?: string;
  airTemp?: number;
  water?: 'Salt' | 'Fresh';
  entry?: 'Shore' | 'Boat';
  weightKg?: number;
  suit?: string;
  activities?: string[];
  equipment?: string[];
  operator?: string;
  trip?: string;
  divemaster?: string;
  boat?: string;
  instructor?: string;
}

/** A buddy's signature on a dive: their name and public key, and an Ed25519 signature over the dive's summary. */
export interface Signature {
  name: string;
  /** Hex public key of the signer's phone. */
  key: string;
  sig: string;
  /** When it was added to this log. */
  at: string;
}

/** A signature drawn with a finger. `path` is SVG path data in a 300 × 120 box. */
export interface HandSignature {
  id: string;
  name: string;
  role?: 'Buddy' | 'Divemaster' | 'Instructor';
  cert?: string;
  path: string;
  at: string;
}

/** A photo kept with a dive. `file` is a path inside the app's documents folder. */
export interface DivePhoto {
  id: string;
  file: string;
  /** When the camera says it was taken, ISO 8601. */
  takenAt?: string;
  caption?: string;
}

export interface VoiceNote {
  file: string;
  durationSec: number;
  recordedAt: string;
}

/** A dive as a parser returns it, before the app gives it an id. */
export type ParsedDive = Omit<Dive, 'id'>;
