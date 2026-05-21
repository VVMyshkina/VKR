export type MaterialKey =
  | "body-front"
  | "body-back"
  | "body-side"
  | "sleeve-near"
  | "sleeve-far"
  | "cuff"
  | "collar"
  | "collar-interior";

export interface RenderSurface {
  readonly id: string;
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
  readonly uvs: Float32Array;
  readonly normals: Float32Array;
  readonly materialKey: MaterialKey;
  readonly layer: number;
}

export interface GarmentCamera {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fovDeg: number;
}

export interface GarmentRenderModel {
  readonly surfaces: readonly RenderSurface[];
  readonly camera: GarmentCamera;
}

export type SweaterMode = "template" | "custom";
export type SweaterView = "front" | "three-quarter-left" | "three-quarter-right";
export type SizePreset = "XS" | "S" | "M" | "L" | "XL" | "XXL";
export type SweaterPart = "body" | "sleeves" | "collar" | "details";
export type SweaterConstruction = "set-in" | "raglan" | "drop-shoulder" | "modified-drop";
export type SweaterSilhouette = "classic" | "oversized" | "fitted" | "cropped";
export type SleeveStyle = "tapered" | "short" | "three-quarter" | "soft-volume";
export type CollarStyle = "crew" | "v-neck" | "mock-neck" | "turtleneck";
export type StitchPattern = "stockinette" | "rib" | "seed" | "cable";
export type PatternPreset =
  | "stockinette"
  | "decorative-rib"
  | "pearl"
  | "cable"
  | "diamonds-honeycomb"
  | "jacquard"
  | "lace";
export type ColorMode = "solid" | "stripes" | "color-block";
export type StripeDirection = "horizontal" | "vertical";
export type PatternZoneId = "body" | "sleeves" | "collar";
export type TrimZoneId = "hem" | "cuffs" | "neckline";
export type TrimPatternKind = "none" | "rib-1x1" | "rib-2x2" | "english-rib";
export type TextureFamily =
  | "merino-fine"
  | "wool-balanced"
  | "alpaca-halo"
  | "bulky-loft"
  | "roving-heavy";
export type YarnWeightCategory = "fingering" | "sport-dk" | "aran-worsted" | "bulky" | "super-bulky";
export type YarnProfileId =
  | "merino-soft"
  | "cotton-clean"
  | "lanagold-aran"
  | "alpaca-air"
  | "mohair-cloud";
export type MakerLevel = "starter" | "advanced" | "pro";
export type ProductionTimeline = "one-week" | "one-month" | "two-months";
export type PackagingOption = "standard" | "gift" | "premium";

export type Point = {
  x: number;
  y: number;
};

export type Bounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type ConnectorSegment = {
  key:
    | "necklineSegment"
    | "leftArmholeSegment"
    | "rightArmholeSegment"
    | "hemSegment"
    | "leftCuffSegment"
    | "rightCuffSegment";
  start: Point;
  cp1: Point;
  cp2: Point;
  end: Point;
};

export type BodyMeasurements = {
  length: number;
  chestWidth: number;
  hemWidth: number;
  shoulderWidth: number;
  armholeDepth: number;
  hemRibHeight: number;
};

export type SleeveMeasurements = {
  length: number;
  upperArmWidth: number;
  cuffWidth: number;
  cuffHeight: number;
};

export type CollarMeasurements = {
  necklineWidth: number;
  necklineDepth: number;
  collarHeight: number;
  ribHeight: number;
  collarFit: number;
  neckTrimHeight: number;
};

export type DetailSettings = {
  hemRib: boolean;
  cuffs: boolean;
  pockets: boolean;
  neckTrim: boolean;
  accentPanel: boolean;
  pocketWidth: number;
  pocketHeight: number;
  pocketColor: string;
  accentPanelColor: string;
  accentPanelWidth: number;
  accentPanelHeight: number;
};

export type PatternZoneSettings = {
  preset: PatternPreset;
  colorMode: ColorMode;
  stripeCount: number;
  stripeDirection: StripeDirection;
  stripeWidth: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  textureScale: number;
};

export type TrimPatternSettings = {
  pattern: TrimPatternKind;
  primaryColor: string;
  secondaryColor: string;
  textureScale: number;
};

export type PatternSettings = {
  stitch: StitchPattern;
  colorMode: ColorMode;
  stripeCount: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  zones: Record<PatternZoneId, PatternZoneSettings>;
  trims: Record<TrimZoneId, TrimPatternSettings>;
};

export type YarnProfile = {
  id: YarnProfileId;
  name: string;
  description: string;
  composition: string;
  weightCategory: YarnWeightCategory;
  skeinWeightG: number;
  metersPerSkein: number;
  pricePerSkein: number;
  recommendedNeedles: number[];
  gaugeSts: number;
  gaugeRows: number;
  gDm2: number;
  masterSpeedGH: number;
  textureFamily: TextureFamily;
  textureScale: number;
  fuzz: number;
  stiffness: number;
  contrast: number;
  thickness: number;
  materialFactor: number;
  basePricePer100g: number;
  laborRate: number;
};

export type ProductionSettings = {
  needleSizeMm: number;
  makerLevel: MakerLevel;
  timeline: ProductionTimeline;
  packaging: PackagingOption;
  overheadCost: number;
  markupPercent: number;
  laborRatePerHour: number;
};

export type MeasurementSnapshot = {
  sizePreset: SizePreset;
  fitEase: number;
  garmentLength: number;
  bustHalf: number;
  hemHalf: number;
  hemRibHeight: number;
  shoulderWidth: number;
  armholeDepth: number;
  sleeveLength: number;
  sleeveUpper: number;
  sleeveCuff: number;
  cuffHeight: number;
  necklineWidth: number;
  necklineDepth: number;
  collarHeight: number;
  neckTrimHeight: number;
  needleSizeMm: number;
};

export type MakerSpec = {
  construction: SweaterConstruction;
  silhouette: SweaterSilhouette;
  sleeveStyle: SleeveStyle;
  collarStyle: CollarStyle;
  stitch: StitchPattern;
  colorMode: ColorMode;
  yarnProfile: YarnProfileId;
  details: DetailSettings;
  measurements: MeasurementSnapshot;
  patternZones: Record<PatternZoneId, PatternZoneSettings>;
  trimZones: Record<TrimZoneId, TrimPatternSettings>;
  production: ProductionSettings;
};

export type CalculationSectionId =
  | "front"
  | "back"
  | "sleeve-left"
  | "sleeve-right"
  | "collar"
  | "hem-rib"
  | "cuff-left"
  | "cuff-right"
  | "neck-trim";

export type CalculationSection = {
  id: CalculationSectionId;
  label: string;
  zone: PatternZoneId | TrimZoneId;
  widthCm: number;
  lengthCm: number;
  areaDm2: number;
  patternLabel: string;
  patternMultiplier: number;
  kSpeed: number;
  colorMultiplier: number;
  rawStitches: number;
  adjustedStitches: number;
  rapportMultiple: number;
  rows: number;
  grams: number;
  meters: number;
  hours: number;
  shaping: string;
};

export type CalculationInput = {
  sections: CalculationSection[];
  totalAreaDm2: number;
  reserveFactor: number;
  pricePerSkein: number;
  skeinWeightG: number;
  metersPerSkein: number;
  laborRatePerHour: number;
  overheadCost: number;
  markupPercent: number;
};

export type CalculationPreview = {
  materialGrams: number;
  materialMeters: number;
  skeins: number;
  laborHours: number;
  yarnCost: number;
  workCost: number;
  overheadCost: number;
  baseCost: number;
  estimatedPrice: number;
  reserveFactor: number;
  confidence: number;
};

export type DerivedSummary = {
  title: string;
  fitLabel: string;
  necklineLabel: string;
  paletteLabel: string;
  yarnLabel: string;
  needleLabel: string;
};

export type KnittingMapEntry = {
  id: CalculationSectionId;
  label: string;
  zone: PatternZoneId | TrimZoneId;
  patternLabel: string;
  needleSizeMm: number;
  gaugeSts: number;
  gaugeRows: number;
  widthCm: number;
  lengthCm: number;
  rawStitches: number;
  adjustedStitches: number;
  rapportMultiple: number;
  rows: number;
  shaping: string;
  yarnGrams: number;
  yarnMeters: number;
};

export type DerivedState = {
  measurements: MeasurementSnapshot;
  makerSpec: MakerSpec;
  calculationInput: CalculationInput;
  calculationPreview: CalculationPreview;
  sectionBreakdown: CalculationSection[];
  knittingMap: KnittingMapEntry[];
  selectedYarn: YarnProfile;
  summary: DerivedSummary;
};

export type ValidationState = {
  notes: string[];
  ranges: Record<string, { min: number; max: number }>;
};

export type SweaterEditorState = {
  mode: SweaterMode;
  view: SweaterView;
  sizePreset: SizePreset;
  fitEase: number;
  construction: SweaterConstruction;
  silhouette: SweaterSilhouette;
  sleeveStyle: SleeveStyle;
  collarStyle: CollarStyle;
  activePart: SweaterPart;
  body: BodyMeasurements;
  sleeves: SleeveMeasurements;
  collar: CollarMeasurements;
  details: DetailSettings;
  pattern: PatternSettings;
  yarnProfileId: YarnProfileId;
  production: ProductionSettings;
  validation: ValidationState;
  derived: DerivedState;
};

export type BodyField = keyof BodyMeasurements;
export type SleeveField = keyof SleeveMeasurements;
export type CollarField = keyof CollarMeasurements;
export type PatternField = keyof PatternSettings;
export type DetailField = keyof DetailSettings;
export type DetailToggleField = "hemRib" | "cuffs" | "pockets" | "neckTrim" | "accentPanel";
export type PatternZoneField = keyof PatternZoneSettings;
export type TrimField = keyof TrimPatternSettings;
export type ProductionField = keyof ProductionSettings;

export type SweaterAction =
  | { type: "set-mode"; mode: SweaterMode }
  | { type: "set-view"; view: SweaterView }
  | { type: "set-size-preset"; preset: SizePreset }
  | { type: "set-fit-ease"; value: number }
  | { type: "set-construction"; construction: SweaterConstruction }
  | { type: "set-silhouette"; silhouette: SweaterSilhouette }
  | { type: "set-sleeve-style"; sleeveStyle: SleeveStyle }
  | { type: "set-collar-style"; collarStyle: CollarStyle }
  | { type: "set-active-part"; part: SweaterPart }
  | { type: "update-body"; field: BodyField; value: number }
  | { type: "update-sleeves"; field: SleeveField; value: number }
  | { type: "update-collar"; field: CollarField; value: number }
  | { type: "update-pattern"; field: PatternField; value: PatternSettings[PatternField] }
  | {
      type: "update-pattern-zone";
      zone: PatternZoneId;
      field: PatternZoneField;
      value: PatternZoneSettings[PatternZoneField];
    }
  | {
      type: "update-trim-pattern";
      trim: TrimZoneId;
      field: TrimField;
      value: TrimPatternSettings[TrimField];
    }
  | { type: "toggle-detail"; field: DetailToggleField }
  | { type: "update-detail"; field: DetailField; value: DetailSettings[DetailField] }
  | { type: "set-yarn-profile"; yarnProfileId: YarnProfileId }
  | { type: "update-production"; field: ProductionField; value: ProductionSettings[ProductionField] }
  | { type: "reset-template" }
  | { type: "reset-custom" };

export type ShapeGeometry = {
  path: string;
  clipPath?: string;
  bounds: Bounds;
};

export type SleeveGeometry = {
  outlinePath: string;
  outlineStrokePath: string;
  cuffPath: string;
  bounds: Bounds;
  connector: ConnectorSegment;
  sidePlanePath?: string;
  sidePlaneBounds?: Bounds;
  endPlanePath?: string;
  endPlaneBounds?: Bounds;
  underPlanePath?: string;
  underPlaneBounds?: Bounds;
  cuffInteriorPath?: string;
  cuffInteriorBounds?: Bounds;
  axisAngleDeg: number;
};

export type CollarSurfaces = {
  bandSurfacePath?: string;
  bandSurfaceBounds?: Bounds;
  innerEdgePath?: string;
  interiorPath?: string;
  interiorBounds?: Bounds;
  highlightPath?: string;
  foldGuidePath?: string;
};

export type BodyVolumeExtras = {
  armholeShadowPath?: string;
  armholeShadowBounds?: Bounds;
  underCollarShadowPath?: string;
  underCollarShadowBounds?: Bounds;
  shoulderRollPath?: string;
  shoulderRollBounds?: Bounds;
};

export type SweaterGeometry = {
  viewport: {
    width: number;
    height: number;
    centerX: number;
    centerY: number;
  };
  bounds: Bounds;
  body: ShapeGeometry & {
    hemRibPath: string;
    necklinePath: string;
    /** Closed neckline shape for body-fabric interior fill in front view (crew/v-neck). */
    necklineInteriorFrontPath?: string;
    leftSeamPath: string;
    rightSeamPath: string;
    outlineStrokePath: string;
    sidePlanePath?: string;
    sidePlaneBounds?: Bounds;
    shoulderPlanePath?: string;
    shoulderPlaneBounds?: Bounds;
  } & BodyVolumeExtras;
  collar: ShapeGeometry & {
    trimPath: string;
  } & CollarSurfaces;
  sleeves: {
    left: SleeveGeometry;
    right: SleeveGeometry;
  };
  details: {
    pockets: ShapeGeometry[];
    accentPanels: ShapeGeometry[];
  };
  connectors: Record<ConnectorSegment["key"], ConnectorSegment>;
  viewTransforms: {
    body: string;
    collar: string;
    leftSleeve: string;
    rightSleeve: string;
    nearSleeve: "left" | "right" | "both";
    bodySide: "left" | "right" | "none";
  };
  measurements: MeasurementSnapshot;
};
