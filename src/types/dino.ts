export type PreservationStatus = 'found' | 'partial' | 'speculated';

export type BoneRegion = 'skull' | 'axial' | 'girdle' | 'forelimb' | 'hindlimb';

export type BodyPlanType =
  | 'sauropod'
  | 'sauropodomorph-plateosaurus'
  | 'theropod-spinosaur'
  | 'theropod-tyrannosaur'
  | 'theropod-cryolophosaurus'
  | 'theropod-monolophosaurus'
  | 'theropod-herrerasaur'
  | 'theropod-allosaur'
  | 'theropod-carcharodontosaur'
  | 'theropod-megaraptor'
  | 'theropod-abelisaur'
  | 'theropod-rajasaur'
  | 'theropod-masiakasaurus'
  | 'theropod-ornithomimosaur-deinocheirus'
  | 'theropod-oviraptorosaur'
  | 'theropod-dromaeosaur'
  | 'theropod-therizinosaur'
  | 'hadrosaur-parasaurolophus'
  | 'ceratopsian-triceratops'
  | 'ceratopsian-diabloceratops'
  | 'ceratopsian-protoceratops'
  | 'stegosaur'
  | 'ankylosaur-sauropelta'
  | 'ankylosaur-euoplocephalus'
  | 'pachycephalosaur'
  | 'pterosaur-azhdarchid'
  | 'pliosaur'
  | 'plesiosaur-elasmosaur'
  | 'mosasaur';

export type ViewMode = 'all' | 'found-only' | 'ghost-speculated';

export interface BoneRecord {
  id: string;
  name: string;
  region: BoneRegion;
  status: PreservationStatus;
  specimen: string;
  dimensions: string;
  description: string;
  /** Optional percentage/count summary of how much of this element is known */
  preservationNote?: string;
}

export interface SpineCurveConfig {
  /** Control points in meters from hip center [x, y, z] where +x is forward (anterior), +y is up */
  neckPoints: [number, number, number][];
  neckCount: number;
  neckSpineScale: number;
  neckRadiusStart: number;
  neckRadiusEnd: number;

  dorsalPoints: [number, number, number][];
  dorsalCount: number;
  dorsalSpineHeights: number[];
  dorsalRadius: number;

  sacralPoints: [number, number, number][];
  sacralCount: number;
  sacralSpineHeight: number;
  sacralRadius: number;

  tailPoints: [number, number, number][];
  tailCount: number;
  tailSpineHeights: number[];
  tailChevronHeights: number[];
  tailRadiusStart: number;
  tailRadiusEnd: number;
}

export interface LimbProportions {
  hipHeight: number;
  hipX: number;
  hipWidth: number;
  femurLength: number;
  femurRadius: number;
  tibiaLength: number;
  tibiaRadius: number;
  fibulaRadius: number;
  footLength: number;
  footToeSpread: number;

  shoulderX: number;
  shoulderY: number;
  shoulderWidth: number;
  scapulaLength: number;
  humerusLength: number;
  humerusRadius: number;
  forearmLength: number;
  forearmRadius: number;
  handLength: number;
  handClawScale: number;
}

export interface StegosaurArmorConfig {
  plates: Array<{
    boneId: string;
    pos: [number, number, number];
    height: number;
    width: number;
    side: 1 | -1;
    tiltZ?: number;
  }>;
  spikes: Array<{
    boneId: string;
    base: [number, number, number];
    tip: [number, number, number];
    radius: number;
  }>;
}

export interface AnkylosaurArmorConfig {
  /** Rows of bony osteoderm scutes hugging the arched back & flanks */
  hasOsteoderms: boolean;
  scuteBoneId: string;
  scuteRows: number;
  scuteScale: number;
  /** Optional long lateral shoulder/neck spikes (Sauropelta!) */
  shoulderSpikes?: Array<{
    boneId: string;
    base: [number, number, number];
    tip: [number, number, number];
    radius: number;
  }>;
  /** Optional heavy bony tail club (Euoplocephalus!) */
  tailClub?: {
    boneId: string;
    pos: [number, number, number];
    size: [number, number, number];
  };
}

export interface SpeciesSpec {
  id: string;
  name: string;
  scientificName: string;
  clade: string;
  period: string;
  formation: string;
  location: string;
  lengthMeters: number;
  heightMeters: number;
  massTonnes: string;
  completenessPercent: number;
  completenessLabel: string;
  primarySpecimen: string;
  /** Optional explicit Wikipedia article URL; defaults to the genus page derived from scientificName. */
  wikipediaUrl?: string;
  summary: string;
  bodyPlan: BodyPlanType;
  sauropodStyle?: 'titanosaur' | 'diplodocid' | 'brachiosaur';
  hasTwinSpines?: boolean;
  isAquatic?: boolean;
  hasTailFluke?: boolean;
  /** Optional override for how many anterior tail vertebrae map to `caudals-proximal` */
  proximalTailCount?: number;
  spine: SpineCurveConfig;
  limbs: LimbProportions;
  skullScale: [number, number, number];
  ribDepth: number;
  ribWidth: number;
  hasGastralia: boolean;
  stegosaurArmor?: StegosaurArmorConfig;
  ankylosaurArmor?: AnkylosaurArmorConfig;
  bones: Record<string, BoneRecord>;
}
