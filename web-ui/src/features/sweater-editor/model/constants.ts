import type {
  BodyMeasurements,
  CollarMeasurements,
  DetailSettings,
  MakerLevel,
  PackagingOption,
  PatternPreset,
  PatternSettings,
  PatternZoneId,
  ProductionSettings,
  ProductionTimeline,
  SizePreset,
  SleeveMeasurements,
  StripeDirection,
  SweaterConstruction,
  SweaterMode,
  SweaterSilhouette,
  SweaterView,
  TrimPatternKind,
  YarnProfile,
} from "./types";

const createZonePattern = (
  preset: PatternPreset,
  primaryColor: string,
  secondaryColor: string,
  accentColor: string,
  colorMode: PatternSettings["colorMode"] = "solid",
  stripeCount = 4,
  textureScale = 1,
  stripeDirection: StripeDirection = "horizontal",
  stripeWidth = 52,
) => ({
  preset,
  colorMode,
  stripeCount,
  stripeDirection,
  stripeWidth,
  primaryColor,
  secondaryColor,
  accentColor,
  textureScale,
});

const createTrimPattern = (
  pattern: TrimPatternKind,
  primaryColor: string,
  secondaryColor: string,
  textureScale = 1,
) => ({
  pattern,
  primaryColor,
  secondaryColor,
  textureScale,
});

const createYarnProfile = (
  profile: Omit<YarnProfile, "basePricePer100g" | "laborRate" | "materialFactor"> & {
    materialFactor?: number;
    laborRate?: number;
  },
): YarnProfile => ({
  ...profile,
  materialFactor: profile.materialFactor ?? 1,
  laborRate: profile.laborRate ?? 1250,
  basePricePer100g: Math.round((profile.pricePerSkein / profile.skeinWeightG) * 100),
});
// masterSpeedGH — скорость вязания мастера v_g (г/ч), параметр раздела 2.2.4 ВКР.
// Значения откалиброваны по весовой плотности gDm2 и исторически замеренному
// удельному времени: v_g = gDm2 / hDm2. Используется в формуле (6):
//   T_knit = Q_final / (v_g × k_speed)

export const SWEATER_VIEWS: Array<{ value: SweaterView; label: string }> = [
  { value: "front", label: "Фронт" },
  { value: "three-quarter-right", label: "3D" },
];

export const MODES: Array<{ value: SweaterMode; label: string; description: string }> = [
  {
    value: "template",
    label: "Базовый шаблон",
    description: "Классическая модель с готовой посадкой и отделкой.",
  },
  {
    value: "custom",
    label: "С нуля",
    description: "Нейтральный шаблон для ручной настройки мерок и узоров.",
  },
];

export const CONSTRUCTIONS: Array<{ value: SweaterConstruction; label: string }> = [
  { value: "set-in", label: "Прямой крой" },
  { value: "raglan", label: "Реглан" },
  { value: "drop-shoulder", label: "Спущенное плечо" },
  { value: "modified-drop", label: "Мягкое спущенное" },
];

export const SILHOUETTES: Array<{ value: SweaterSilhouette; label: string }> = [
  { value: "classic", label: "Классический" },
  { value: "oversized", label: "Оверсайз" },
  { value: "fitted", label: "Приталенный" },
  { value: "cropped", label: "Укороченный" },
];

export const SLEEVE_STYLES = [
  { value: "tapered", label: "Длинный зауженный" },
  { value: "short", label: "Короткий" },
  { value: "three-quarter", label: "Три четверти" },
  { value: "soft-volume", label: "Мягкий объем" },
] as const;

export const COLLAR_STYLES = [
  { value: "crew", label: "Круглый" },
  { value: "v-neck", label: "V-вырез" },
  { value: "mock-neck", label: "Стойка" },
  { value: "turtleneck", label: "Гольф" },
] as const;

export const STITCHES = [
  { value: "stockinette", label: "Лицевая гладь" },
  { value: "rib", label: "Резинка" },
  { value: "seed", label: "Жемчужная" },
  { value: "cable", label: "Косы" },
] as const;

export const PATTERN_PRESETS: Array<{ value: PatternPreset; label: string; rapport: number }> = [
  { value: "stockinette", label: "Лицевая гладь", rapport: 1 },
  { value: "decorative-rib", label: "Декоративная резинка", rapport: 2 },
  { value: "pearl", label: "Жемчужный узор", rapport: 2 },
  { value: "cable", label: "Косы", rapport: 8 },
  { value: "diamonds-honeycomb", label: "Ромбы / соты", rapport: 12 },
  { value: "jacquard", label: "Жаккард", rapport: 8 },
  { value: "lace", label: "Ажур", rapport: 6 },
];

export const TRIM_PATTERNS: Array<{ value: TrimPatternKind; label: string; rapport: number }> = [
  { value: "none", label: "Без отделки", rapport: 1 },
  { value: "rib-1x1", label: "Резинка 1x1", rapport: 2 },
  { value: "rib-2x2", label: "Резинка 2x2", rapport: 4 },
  { value: "english-rib", label: "Английская резинка", rapport: 2 },
];

export const PATTERN_ZONES: Array<{ value: PatternZoneId; label: string }> = [
  { value: "body", label: "Корпус" },
  { value: "sleeves", label: "Рукава" },
  { value: "collar", label: "Горловина / воротник" },
];

export const COLOR_MODES = [
  { value: "solid", label: "Однотонный" },
  { value: "stripes", label: "Полосы" },
  { value: "color-block", label: "Цветные блоки" },
] as const;

export const STRIPE_DIRECTIONS: Array<{ value: StripeDirection; label: string }> = [
  { value: "horizontal", label: "Горизонтальные" },
  { value: "vertical", label: "Вертикальные" },
];

export const MAKER_LEVELS: Array<{
  value: MakerLevel;
  label: string;
  laborRatePerHour: number;
}> = [
  { value: "starter", label: "Новичок", laborRatePerHour: 350 },
  { value: "advanced", label: "Продвинутый", laborRatePerHour: 700 },
  { value: "pro", label: "Профи", laborRatePerHour: 1200 },
];

export const PRODUCTION_TIMELINES: Array<{
  value: ProductionTimeline;
  label: string;
  markupPercent: number;
}> = [
  { value: "one-week", label: "Неделя", markupPercent: 30 },
  { value: "one-month", label: "Месяц", markupPercent: 18 },
  { value: "two-months", label: "Два месяца", markupPercent: 10 },
];

export const PACKAGING_OPTIONS: Array<{
  value: PackagingOption;
  label: string;
  overheadCost: number;
}> = [
  { value: "standard", label: "Обычная", overheadCost: 0 },
  { value: "gift", label: "Подарочная", overheadCost: 900 },
  { value: "premium", label: "Премиальная", overheadCost: 1800 },
];

export const DEFAULT_BODY_TEMPLATE: BodyMeasurements = {
  length: 58,
  chestWidth: 47,
  hemWidth: 46,
  shoulderWidth: 40,
  armholeDepth: 18,
  hemRibHeight: 7,
};

export const DEFAULT_SLEEVES_TEMPLATE: SleeveMeasurements = {
  length: 57,
  upperArmWidth: 28,
  cuffWidth: 17,
  cuffHeight: 7,
};

export const DEFAULT_COLLAR_TEMPLATE: CollarMeasurements = {
  necklineWidth: 18,
  necklineDepth: 8,
  collarHeight: 6,
  ribHeight: 5,
  collarFit: 0,
  neckTrimHeight: 3,
};

export const DEFAULT_DETAILS: DetailSettings = {
  hemRib: true,
  cuffs: true,
  pockets: false,
  neckTrim: true,
  accentPanel: false,
  pocketWidth: 12,
  pocketHeight: 12,
  pocketColor: "#A86A49",
  accentPanelColor: "#7E5034",
  accentPanelWidth: 20,
  accentPanelHeight: 10,
};

export const DEFAULT_PATTERN: PatternSettings = {
  stitch: "stockinette",
  colorMode: "solid",
  stripeCount: 4,
  primaryColor: "#B7724D",
  secondaryColor: "#D8B091",
  accentColor: "#7E5034",
  zones: {
    body: createZonePattern("stockinette", "#B7724D", "#D8B091", "#7E5034", "solid", 4, 1),
    sleeves: createZonePattern("stockinette", "#B7724D", "#D8B091", "#7E5034", "solid", 4, 1),
    collar: createZonePattern("decorative-rib", "#AF6E48", "#D9B89D", "#744832", "solid", 4, 0.92),
  },
  trims: {
    hem: createTrimPattern("rib-2x2", "#AA6946", "#D7B292", 0.96),
    cuffs: createTrimPattern("rib-2x2", "#AA6946", "#D7B292", 0.94),
    neckline: createTrimPattern("rib-1x1", "#A46744", "#DAB99E", 0.9),
  },
};

export const DEFAULT_PRODUCTION: ProductionSettings = {
  needleSizeMm: 5,
  makerLevel: "starter",
  timeline: "one-week",
  packaging: "gift",
  overheadCost: 900,
  markupPercent: 30,
  laborRatePerHour: 350,
};

export const SIZE_BASES: Record<
  SizePreset,
  BodyMeasurements &
    Pick<SleeveMeasurements, "length" | "upperArmWidth" | "cuffWidth"> &
    Pick<CollarMeasurements, "necklineWidth">
> = {
  XS: {
    length: 54,
    chestWidth: 37,
    hemWidth: 36,
    shoulderWidth: 36,
    armholeDepth: 16,
    hemRibHeight: 6,
    upperArmWidth: 25,
    cuffWidth: 15,
    necklineWidth: 16,
  },
  S: {
    length: 56,
    chestWidth: 42,
    hemWidth: 41,
    shoulderWidth: 38,
    armholeDepth: 17,
    hemRibHeight: 6,
    upperArmWidth: 26,
    cuffWidth: 16,
    necklineWidth: 17,
  },
  M: {
    length: 58,
    chestWidth: 47,
    hemWidth: 46,
    shoulderWidth: 40,
    armholeDepth: 18,
    hemRibHeight: 7,
    upperArmWidth: 28,
    cuffWidth: 17,
    necklineWidth: 18,
  },
  L: {
    length: 61,
    chestWidth: 52,
    hemWidth: 50,
    shoulderWidth: 43,
    armholeDepth: 20,
    hemRibHeight: 7,
    upperArmWidth: 31,
    cuffWidth: 19,
    necklineWidth: 20,
  },
  XL: {
    length: 64,
    chestWidth: 57,
    hemWidth: 55,
    shoulderWidth: 45,
    armholeDepth: 21,
    hemRibHeight: 8,
    upperArmWidth: 35,
    cuffWidth: 21,
    necklineWidth: 22,
  },
  XXL: {
    length: 67,
    chestWidth: 61,
    hemWidth: 59,
    shoulderWidth: 47,
    armholeDepth: 23,
    hemRibHeight: 8,
    upperArmWidth: 37,
    cuffWidth: 22,
    necklineWidth: 24,
  },
};

export const YARN_PROFILES: YarnProfile[] = [
  createYarnProfile({
    id: "merino-soft",
    name: "Drops Baby Merino",
    description: "Тонкая мериносовая пряжа для аккуратной гладкой фактуры.",
    composition: "100% merino wool",
    weightCategory: "fingering",
    skeinWeightG: 50,
    metersPerSkein: 175,
    pricePerSkein: 700,
    recommendedNeedles: [2.5, 3],
    gaugeSts: 28,
    gaugeRows: 38,
    gDm2: 4,
    masterSpeedGH: 4.5,  // v_g ≈ gDm2 / hDm2; 1064 петель/дм² → ~0.89 ч/дм²
    textureFamily: "merino-fine",
    textureScale: 15,
    fuzz: 0.1,
    stiffness: 0.22,
    contrast: 0.24,
    thickness: 0.14,
    materialFactor: 0.92,
  }),
  createYarnProfile({
    id: "cotton-clean",
    name: "Alize Lanagold Fine",
    description: "Универсальная полушерсть со спокойной петлей для повседневного трикотажа.",
    composition: "49% wool, 51% acrylic",
    weightCategory: "sport-dk",
    skeinWeightG: 100,
    metersPerSkein: 310,
    pricePerSkein: 360,
    recommendedNeedles: [3, 3.5, 4],
    gaugeSts: 24,
    gaugeRows: 32,
    gDm2: 5.5,
    masterSpeedGH: 8.5,  // v_g ≈ 5.5 / 0.64; 768 петель/дм² → ~0.64 ч/дм²
    textureFamily: "wool-balanced",
    textureScale: 17,
    fuzz: 0.12,
    stiffness: 0.24,
    contrast: 0.22,
    thickness: 0.18,
    materialFactor: 1,
  }),
  createYarnProfile({
    id: "lanagold-aran",
    name: "Alize Lanagold",
    description: "Плотная aran/worsted фактура для классических теплых свитеров.",
    composition: "49% wool, 51% acrylic",
    weightCategory: "aran-worsted",
    skeinWeightG: 100,
    metersPerSkein: 240,
    pricePerSkein: 350,
    recommendedNeedles: [4.5, 5],
    gaugeSts: 19,
    gaugeRows: 26,
    gDm2: 7,
    masterSpeedGH: 17,   // v_g ≈ 7 / 0.41; 494 петли/дм² → ~0.41 ч/дм²
    textureFamily: "wool-balanced",
    textureScale: 19,
    fuzz: 0.16,
    stiffness: 0.26,
    contrast: 0.28,
    thickness: 0.24,
    materialFactor: 1.08,
  }),
  createYarnProfile({
    id: "alpaca-air",
    name: "Drops Nepal",
    description: "Объемная смесовая пряжа с мягким ворсом и выраженной глубиной поверхности.",
    composition: "65% wool, 35% alpaca",
    weightCategory: "bulky",
    skeinWeightG: 50,
    metersPerSkein: 75,
    pricePerSkein: 520,
    recommendedNeedles: [5.5, 6],
    gaugeSts: 15,
    gaugeRows: 22,
    gDm2: 9,
    masterSpeedGH: 33,   // v_g ≈ 9 / 0.275; 330 петель/дм² → ~0.275 ч/дм²
    textureFamily: "alpaca-halo",
    textureScale: 22,
    fuzz: 0.34,
    stiffness: 0.18,
    contrast: 0.18,
    thickness: 0.3,
    materialFactor: 1.12,
  }),
  createYarnProfile({
    id: "mohair-cloud",
    name: "YarnArt Merino Bulky",
    description: "Очень объемная пряжа для крупной петли и выраженного 2.5D-рельефа.",
    composition: "30% wool, 70% acrylic",
    weightCategory: "super-bulky",
    skeinWeightG: 100,
    metersPerSkein: 100,
    pricePerSkein: 620,
    recommendedNeedles: [7, 8],
    gaugeSts: 11,
    gaugeRows: 16,
    gDm2: 11,
    masterSpeedGH: 75,   // v_g ≈ 11 / 0.147; 176 петель/дм² → ~0.147 ч/дм²
    textureFamily: "roving-heavy",
    textureScale: 24,
    fuzz: 0.2,
    stiffness: 0.28,
    contrast: 0.32,
    thickness: 0.38,
    materialFactor: 1.22,
  }),
];

// kSpeed — коэффициент сложности узора k_speed из таблицы 1.2 ВКР (раздел 2.2.4).
// Используется в формуле времени изготовления: T_knit = Q_final / (v_g × k_speed).
// Значения из ВКР (явно заданы): stockinette=1.00, cable=0.80, jacquard=0.70.
// Остальные экстраполированы по сложности вязки.
export const PATTERN_MULTIPLIERS: Record<
  PatternPreset,
  {
    yarn: number;
    kSpeed: number;
    rapport: number;
    legacyStitch: PatternSettings["stitch"];
    label: string;
  }
> = {
  stockinette:        { yarn: 1,    kSpeed: 1.00, rapport: 1,  legacyStitch: "stockinette", label: "Лицевая гладь" },
  "decorative-rib":   { yarn: 1.1,  kSpeed: 0.85, rapport: 2,  legacyStitch: "rib",         label: "Декоративная резинка" },
  pearl:              { yarn: 1.05, kSpeed: 0.88, rapport: 2,  legacyStitch: "seed",        label: "Жемчужный узор" },
  cable:              { yarn: 1.35, kSpeed: 0.80, rapport: 8,  legacyStitch: "cable",       label: "Косы" },       // k_speed по ВКР табл. 1.2
  "diamonds-honeycomb":{ yarn: 1.3, kSpeed: 0.80, rapport: 12, legacyStitch: "cable",       label: "Ромбы / соты" },
  jacquard:           { yarn: 1.2,  kSpeed: 0.70, rapport: 8,  legacyStitch: "stockinette", label: "Жаккард" },    // k_speed по ВКР табл. 1.2
  lace:               { yarn: 1,    kSpeed: 0.65, rapport: 6,  legacyStitch: "seed",        label: "Ажур" },
};

export const TRIM_PATTERN_META: Record<
  TrimPatternKind,
  { yarn: number; kSpeed: number; rapport: number; legacyStitch: PatternSettings["stitch"]; label: string }
> = {
  none:          { yarn: 1,    kSpeed: 1.00, rapport: 1, legacyStitch: "stockinette", label: "Без отделки" },
  "rib-1x1":     { yarn: 1.1,  kSpeed: 0.90, rapport: 2, legacyStitch: "rib",         label: "Резинка 1x1" },
  "rib-2x2":     { yarn: 1.1,  kSpeed: 0.88, rapport: 4, legacyStitch: "rib",         label: "Резинка 2x2" },
  "english-rib": { yarn: 1.18, kSpeed: 0.85, rapport: 2, legacyStitch: "rib",         label: "Английская резинка" },
};

export const RANGE_LIMITS = {
  body: {
    length: { min: 44, max: 78 },
    chestWidth: { min: 34, max: 64 },
    hemWidth: { min: 34, max: 68 },
    shoulderWidth: { min: 34, max: 48 },
    armholeDepth: { min: 15, max: 26 },
    hemRibHeight: { min: 3, max: 14 },
  },
  sleeves: {
    length: { min: 38, max: 68 },
    upperArmWidth: { min: 18, max: 38 },
    cuffWidth: { min: 13, max: 24 },
    cuffHeight: { min: 3, max: 14 },
  },
  collar: {
    necklineWidth: { min: 14, max: 28 },
    necklineDepth: { min: 4, max: 22 },
    collarHeight: { min: 2, max: 26 },
    ribHeight: { min: 2, max: 16 },
    collarFit: { min: -3, max: 6 },
    neckTrimHeight: { min: 1, max: 8 },
  },
  pattern: {
    stripeCount: { min: 2, max: 8 },
    stripeWidth: { min: 20, max: 90 },
    textureScale: { min: 0.6, max: 1.6 },
  },
  details: {
    pocketWidth: { min: 8, max: 18 },
    pocketHeight: { min: 8, max: 18 },
    accentPanelWidth: { min: 10, max: 35 },
    accentPanelHeight: { min: 6, max: 20 },
  },
  production: {
    needleSizeMm: { min: 2, max: 12 },
    overheadCost: { min: 0, max: 10000 },
    markupPercent: { min: 0, max: 150 },
    laborRatePerHour: { min: 300, max: 5000 },
  },
  fitEase: { min: 0, max: 18 },
} as const;

export const PART_TITLES = {
  body: "Тело",
  sleeves: "Рукава",
  collar: "Воротник",
  details: "Детали",
} as const;

export const DEFAULT_VIEW: SweaterView = "front";
