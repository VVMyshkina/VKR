import {
  DEFAULT_BODY_TEMPLATE,
  DEFAULT_COLLAR_TEMPLATE,
  DEFAULT_DETAILS,
  DEFAULT_PATTERN,
  DEFAULT_PRODUCTION,
  DEFAULT_SLEEVES_TEMPLATE,
  MAKER_LEVELS,
  PACKAGING_OPTIONS,
  PATTERN_MULTIPLIERS,
  RANGE_LIMITS,
  PRODUCTION_TIMELINES,
  SIZE_BASES,
  TRIM_PATTERN_META,
  YARN_PROFILES,
} from "./constants";
import type {
  CalculationInput,
  CalculationPreview,
  CalculationSection,
  CalculationSectionId,
  DerivedState,
  MeasurementSnapshot,
  PatternPreset,
  PatternSettings,
  PatternZoneId,
  ProductionSettings,
  SizePreset,
  SweaterEditorState,
  SweaterMode,
  SweaterSilhouette,
  TrimPatternKind,
  ValidationState,
  YarnProfile,
} from "./types";

const round1 = (value: number) => Math.round(value * 10) / 10;
const round2 = (value: number) => Math.round(value * 100) / 100;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);
const finiteOr = (value: unknown, fallback: number) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const silhouetteFitLabel: Record<SweaterSilhouette, string> = {
  classic: "Спокойная классика",
  oversized: "Свободная посадка",
  fitted: "Ближе к фигуре",
  cropped: "Укороченный акцент",
};

const necklineLabels = {
  crew: "Круглая горловина",
  "v-neck": "V-образная горловина",
  "mock-neck": "Стойка",
  turtleneck: "Высокий воротник",
} as const;

const paletteLabels = {
  solid: "Однотонная палитра",
  stripes: "Полосы",
  "color-block": "Цветные блоки",
} as const;

const sectionLabels: Record<CalculationSectionId, string> = {
  front: "Перед",
  back: "Спинка",
  "sleeve-left": "Левый рукав",
  "sleeve-right": "Правый рукав",
  collar: "Воротник",
  "hem-rib": "Нижняя резинка",
  "cuff-left": "Левая манжета",
  "cuff-right": "Правая манжета",
  "neck-trim": "Обвязка горловины",
};

const defaultZoneOrder: PatternZoneId[] = ["body", "sleeves", "collar"];
const defaultTrimOrder = ["hem", "cuffs", "neckline"] as const;

const pickDefaultNeedleSize = (profile: YarnProfile) =>
  profile.recommendedNeedles[Math.floor((profile.recommendedNeedles.length - 1) / 2)] ??
  profile.recommendedNeedles[0] ??
  DEFAULT_PRODUCTION.needleSizeMm;

export const getSelectedYarnProfileById = (yarnProfileId: SweaterEditorState["yarnProfileId"]) =>
  YARN_PROFILES.find((profile) => profile.id === yarnProfileId) ?? YARN_PROFILES[0];

const getOptionByValue = <T extends { value: string }>(
  options: T[],
  value: unknown,
  fallback: T,
) => options.find((option) => option.value === value) ?? fallback;

const getPatternMeta = (preset: PatternPreset) => PATTERN_MULTIPLIERS[preset];
const getTrimMeta = (pattern: TrimPatternKind) => TRIM_PATTERN_META[pattern];

const ceilToMultiple = (value: number, multiple: number) => {
  if (multiple <= 1) {
    return Math.ceil(value);
  }
  return Math.ceil(value / multiple) * multiple;
};

const clonePatternDefaults = (pattern: PatternSettings): PatternSettings => {
  const baseBodyZone = pattern.zones?.body ?? DEFAULT_PATTERN.zones.body;
  const nextZones = {
    body: { ...DEFAULT_PATTERN.zones.body, ...pattern.zones?.body },
    sleeves: { ...DEFAULT_PATTERN.zones.sleeves, ...pattern.zones?.sleeves },
    collar: { ...DEFAULT_PATTERN.zones.collar, ...pattern.zones?.collar },
  };
  const nextTrims = {
    hem: { ...DEFAULT_PATTERN.trims.hem, ...pattern.trims?.hem },
    cuffs: { ...DEFAULT_PATTERN.trims.cuffs, ...pattern.trims?.cuffs },
    neckline: { ...DEFAULT_PATTERN.trims.neckline, ...pattern.trims?.neckline },
  };
  const stitchedBody = baseBodyZone ?? nextZones.body;
  const legacyMeta = getPatternMeta(stitchedBody.preset);

  return {
    ...DEFAULT_PATTERN,
    ...pattern,
    stitch: legacyMeta.legacyStitch,
    colorMode: stitchedBody.colorMode,
    stripeCount: stitchedBody.stripeCount,
    primaryColor: stitchedBody.primaryColor,
    secondaryColor: stitchedBody.secondaryColor,
    accentColor: stitchedBody.accentColor,
    zones: nextZones,
    trims: nextTrims,
  };
};

const colorMultiplierForZone = (preset: PatternPreset, colorMode: PatternSettings["colorMode"]) => {
  if (preset === "jacquard") {
    return 1.1;
  }
  return colorMode === "solid" ? 1 : 1.1;
};

const describeZonePattern = (
  preset: PatternPreset,
  colorMode: PatternSettings["colorMode"],
) => {
  const meta = getPatternMeta(preset);
  return colorMode === "solid" ? meta.label : `${meta.label}, ${paletteLabels[colorMode]}`;
};

const deriveMeasurements = (
  state: SweaterEditorState,
  selectedYarn: YarnProfile,
): MeasurementSnapshot => {
  const needleSizeMm = round1(
    clamp(
      state.production.needleSizeMm || pickDefaultNeedleSize(selectedYarn),
      RANGE_LIMITS.production.needleSizeMm.min,
      RANGE_LIMITS.production.needleSizeMm.max,
    ),
  );

  return {
    sizePreset: state.sizePreset,
    fitEase: state.fitEase,
    garmentLength: round1(state.body.length),
    bustHalf: round1(state.body.chestWidth),
    hemHalf: round1(state.body.hemWidth),
    hemRibHeight: round1(state.body.hemRibHeight),
    shoulderWidth: round1(state.body.shoulderWidth),
    armholeDepth: round1(state.body.armholeDepth),
    sleeveLength: round1(state.sleeves.length),
    sleeveUpper: round1(state.sleeves.upperArmWidth),
    sleeveCuff: round1(state.sleeves.cuffWidth),
    cuffHeight: round1(state.sleeves.cuffHeight),
    necklineWidth: round1(state.collar.necklineWidth),
    necklineDepth: round1(state.collar.necklineDepth),
    collarHeight: round1(state.collar.collarHeight),
    neckTrimHeight: round1(state.collar.neckTrimHeight),
    needleSizeMm,
  };
};

const buildShapingText = (
  sectionId: CalculationSectionId,
  measurements: MeasurementSnapshot,
  patternLabel: string,
) => {
  switch (sectionId) {
    case "front":
    case "back":
      return `Низ ${measurements.hemHalf} см -> грудь ${measurements.bustHalf} см, узор ${patternLabel.toLowerCase()}.`;
    case "sleeve-left":
    case "sleeve-right":
      return `От ${measurements.sleeveUpper} см у оката к ${measurements.sleeveCuff} см у манжеты.`;
    case "collar":
      return `Высота ${measurements.collarHeight} см по окружности горловины.`;
    case "hem-rib":
      return `Отделка по низу высотой ${measurements.hemRibHeight} см.`;
    case "cuff-left":
    case "cuff-right":
      return `Манжета высотой ${measurements.cuffHeight} см с плотной посадкой.`;
    case "neck-trim":
      return `Обвязка горловины высотой ${measurements.neckTrimHeight} см.`;
    default:
      return "";
  }
};

// createSection реализует расчёт по формулам ВКР (раздел 2.2):
//   Q_section = ρ × A_adj × f_stitch × f_color   (расход пряжи, формула (4))
//   T_section = Q_section / (v_g × k_speed)        (время вязания, формула (6))
// где:
//   ρ          = gramsPerDm2 (г/дм²) — поверхностная плотность пряжи
//   A_adj      = areaDm2 × (1 + k_edge) — площадь с учётом припуска на кромки
//   f_stitch   = patternMultiplier — коэффициент типа вязки (табл. 1.2)
//   f_color    = colorMultiplier — коэффициент цветового решения
//   v_g        = masterSpeedGH (г/ч) — скорость вязания конкретного мастера
//   k_speed    = kSpeed — коэффициент сложности узора (табл. 1.2)
const createSection = ({
  id,
  zone,
  widthCm,
  lengthCm,
  areaDm2,
  patternLabel,
  patternMultiplier,
  kSpeed,
  colorMultiplier,
  rapportMultiple,
  gaugeSts,
  gaugeRows,
  gramsPerDm2,
  masterSpeedGH,
  kEdge,
  shaping,
  meterRatio,
}: {
  id: CalculationSectionId;
  zone: CalculationSection["zone"];
  widthCm: number;
  lengthCm: number;
  areaDm2: number;
  patternLabel: string;
  patternMultiplier: number;
  kSpeed: number;
  colorMultiplier: number;
  rapportMultiple: number;
  gaugeSts: number;
  gaugeRows: number;
  gramsPerDm2: number;
  masterSpeedGH: number;
  kEdge: number;
  shaping: string;
  meterRatio: number;
}): CalculationSection => {
  const rawStitches = Math.ceil(widthCm * gaugeSts / 10);
  const adjustedStitches = ceilToMultiple(rawStitches, rapportMultiple);
  const rows = Math.ceil(lengthCm * gaugeRows / 10);
  // A_adj = A × (1 + k_edge) — площадь с припуском на кромки (ВКР, раздел 2.2.2)
  const areaAdj = areaDm2 * (1 + kEdge);
  // Q = ρ × A_adj × f_stitch × f_color (формула (4))
  const grams = round1(areaAdj * gramsPerDm2 * patternMultiplier * colorMultiplier);
  // T = Q / (v_g × k_speed) (формула (6))
  const hours = round2(grams / (masterSpeedGH * kSpeed));
  const meters = Math.round(grams * meterRatio);

  return {
    id,
    label: sectionLabels[id],
    zone,
    widthCm: round1(widthCm),
    lengthCm: round1(lengthCm),
    areaDm2: round2(areaDm2),
    patternLabel,
    patternMultiplier,
    kSpeed,
    colorMultiplier,
    rawStitches,
    adjustedStitches,
    rapportMultiple,
    rows,
    grams,
    meters,
    hours,
    shaping,
  };
};

const buildCalculationSections = (
  state: SweaterEditorState,
  measurements: MeasurementSnapshot,
  selectedYarn: YarnProfile,
): CalculationSection[] => {
  const meterRatio = selectedYarn.metersPerSkein / selectedYarn.skeinWeightG;
  const bodyZone = state.pattern.zones.body;
  const sleevesZone = state.pattern.zones.sleeves;
  const collarZone = state.pattern.zones.collar;
  const hemTrim = state.pattern.trims.hem;
  const cuffTrim = state.pattern.trims.cuffs;
  const necklineTrim = state.pattern.trims.neckline;

  const bodyMeta = getPatternMeta(bodyZone.preset);
  const sleeveMeta = getPatternMeta(sleevesZone.preset);
  const collarMeta = getPatternMeta(collarZone.preset);
  const hemTrimMeta = getTrimMeta(hemTrim.pattern);
  const cuffTrimMeta = getTrimMeta(cuffTrim.pattern);
  const necklineTrimMeta = getTrimMeta(necklineTrim.pattern);

  const sleeveArea = ((measurements.sleeveUpper + measurements.sleeveCuff) / 2) * measurements.sleeveLength / 100;
  const collarCircumference = measurements.necklineWidth * Math.PI;
  // Площадь воротника — боковая поверхность цилиндра (без крышки):
  //   A = C × h = π·d × h  (воротник — полоса ткани, замкнутая в кольцо)
  const collarArea = collarCircumference * measurements.collarHeight / 100;
  const hemRibArea = (measurements.bustHalf * 2) * measurements.hemRibHeight / 100;
  const cuffArea = measurements.sleeveCuff * measurements.cuffHeight / 100;
  const neckTrimArea = collarCircumference * measurements.neckTrimHeight / 100;

  // k_edge — припуск на кромки (ВКР, раздел 2.2.2): тело/рукава 0.07, горловина 0.10, отделка 0.05
  const K_EDGE_BODY   = 0.07;
  const K_EDGE_SLEEVE = 0.07;
  const K_EDGE_COLLAR = 0.10;
  const K_EDGE_TRIM   = 0.05;
  const hasSeparateCollar = state.collarStyle === "mock-neck" || state.collarStyle === "turtleneck";

  const sections: CalculationSection[] = [
    createSection({
      id: "front",
      zone: "body",
      widthCm: measurements.hemHalf,
      lengthCm: measurements.garmentLength,
      areaDm2: measurements.bustHalf * measurements.garmentLength / 100,
      patternLabel: describeZonePattern(bodyZone.preset, bodyZone.colorMode),
      patternMultiplier: bodyMeta.yarn,
      kSpeed: bodyMeta.kSpeed,
      colorMultiplier: colorMultiplierForZone(bodyZone.preset, bodyZone.colorMode),
      rapportMultiple: bodyMeta.rapport,
      gaugeSts: selectedYarn.gaugeSts,
      gaugeRows: selectedYarn.gaugeRows,
      gramsPerDm2: selectedYarn.gDm2,
      masterSpeedGH: selectedYarn.masterSpeedGH,
      kEdge: K_EDGE_BODY,
      shaping: buildShapingText("front", measurements, bodyMeta.label),
      meterRatio,
    }),
    createSection({
      id: "back",
      zone: "body",
      widthCm: measurements.hemHalf,
      lengthCm: measurements.garmentLength,
      areaDm2: measurements.bustHalf * measurements.garmentLength / 100,
      patternLabel: describeZonePattern(bodyZone.preset, bodyZone.colorMode),
      patternMultiplier: bodyMeta.yarn,
      kSpeed: bodyMeta.kSpeed,
      colorMultiplier: colorMultiplierForZone(bodyZone.preset, bodyZone.colorMode),
      rapportMultiple: bodyMeta.rapport,
      gaugeSts: selectedYarn.gaugeSts,
      gaugeRows: selectedYarn.gaugeRows,
      gramsPerDm2: selectedYarn.gDm2,
      masterSpeedGH: selectedYarn.masterSpeedGH,
      kEdge: K_EDGE_BODY,
      shaping: buildShapingText("back", measurements, bodyMeta.label),
      meterRatio,
    }),
    createSection({
      id: "sleeve-left",
      zone: "sleeves",
      widthCm: measurements.sleeveUpper,
      lengthCm: measurements.sleeveLength,
      areaDm2: sleeveArea,
      patternLabel: describeZonePattern(sleevesZone.preset, sleevesZone.colorMode),
      patternMultiplier: sleeveMeta.yarn,
      kSpeed: sleeveMeta.kSpeed,
      colorMultiplier: colorMultiplierForZone(sleevesZone.preset, sleevesZone.colorMode),
      rapportMultiple: sleeveMeta.rapport,
      gaugeSts: selectedYarn.gaugeSts,
      gaugeRows: selectedYarn.gaugeRows,
      gramsPerDm2: selectedYarn.gDm2,
      masterSpeedGH: selectedYarn.masterSpeedGH,
      kEdge: K_EDGE_SLEEVE,
      shaping: buildShapingText("sleeve-left", measurements, sleeveMeta.label),
      meterRatio,
    }),
    createSection({
      id: "sleeve-right",
      zone: "sleeves",
      widthCm: measurements.sleeveUpper,
      lengthCm: measurements.sleeveLength,
      areaDm2: sleeveArea,
      patternLabel: describeZonePattern(sleevesZone.preset, sleevesZone.colorMode),
      patternMultiplier: sleeveMeta.yarn,
      kSpeed: sleeveMeta.kSpeed,
      colorMultiplier: colorMultiplierForZone(sleevesZone.preset, sleevesZone.colorMode),
      rapportMultiple: sleeveMeta.rapport,
      gaugeSts: selectedYarn.gaugeSts,
      gaugeRows: selectedYarn.gaugeRows,
      gramsPerDm2: selectedYarn.gDm2,
      masterSpeedGH: selectedYarn.masterSpeedGH,
      kEdge: K_EDGE_SLEEVE,
      shaping: buildShapingText("sleeve-right", measurements, sleeveMeta.label),
      meterRatio,
    }),
  ];

  if (hasSeparateCollar) {
    sections.push(
      createSection({
        id: "collar",
        zone: "collar",
        widthCm: collarCircumference,
        lengthCm: measurements.collarHeight,
        areaDm2: collarArea,
        patternLabel: describeZonePattern(collarZone.preset, collarZone.colorMode),
        patternMultiplier: collarMeta.yarn,
        kSpeed: collarMeta.kSpeed,
        colorMultiplier: colorMultiplierForZone(collarZone.preset, collarZone.colorMode),
        rapportMultiple: collarMeta.rapport,
        gaugeSts: selectedYarn.gaugeSts,
        gaugeRows: selectedYarn.gaugeRows,
        gramsPerDm2: selectedYarn.gDm2,
        masterSpeedGH: selectedYarn.masterSpeedGH,
        kEdge: K_EDGE_COLLAR,
        shaping: buildShapingText("collar", measurements, collarMeta.label),
        meterRatio,
      }),
    );
  }

  if (state.details.hemRib && hemTrim.pattern !== "none") {
    sections.push(
      createSection({
        id: "hem-rib",
        zone: "hem",
        widthCm: measurements.bustHalf * 2,
        lengthCm: measurements.hemRibHeight,
        areaDm2: hemRibArea,
        patternLabel: hemTrimMeta.label,
        patternMultiplier: hemTrimMeta.yarn,
        kSpeed: hemTrimMeta.kSpeed,
        colorMultiplier: 1,
        rapportMultiple: hemTrimMeta.rapport,
        gaugeSts: selectedYarn.gaugeSts,
        gaugeRows: selectedYarn.gaugeRows,
        gramsPerDm2: selectedYarn.gDm2,
        masterSpeedGH: selectedYarn.masterSpeedGH,
        kEdge: K_EDGE_TRIM,
        shaping: buildShapingText("hem-rib", measurements, hemTrimMeta.label),
        meterRatio,
      }),
    );
  }

  if (state.details.cuffs && cuffTrim.pattern !== "none") {
    sections.push(
      createSection({
        id: "cuff-left",
        zone: "cuffs",
        widthCm: measurements.sleeveCuff,
        lengthCm: measurements.cuffHeight,
        areaDm2: cuffArea,
        patternLabel: cuffTrimMeta.label,
        patternMultiplier: cuffTrimMeta.yarn,
        kSpeed: cuffTrimMeta.kSpeed,
        colorMultiplier: 1,
        rapportMultiple: cuffTrimMeta.rapport,
        gaugeSts: selectedYarn.gaugeSts,
        gaugeRows: selectedYarn.gaugeRows,
        gramsPerDm2: selectedYarn.gDm2,
        masterSpeedGH: selectedYarn.masterSpeedGH,
        kEdge: K_EDGE_TRIM,
        shaping: buildShapingText("cuff-left", measurements, cuffTrimMeta.label),
        meterRatio,
      }),
      createSection({
        id: "cuff-right",
        zone: "cuffs",
        widthCm: measurements.sleeveCuff,
        lengthCm: measurements.cuffHeight,
        areaDm2: cuffArea,
        patternLabel: cuffTrimMeta.label,
        patternMultiplier: cuffTrimMeta.yarn,
        kSpeed: cuffTrimMeta.kSpeed,
        colorMultiplier: 1,
        rapportMultiple: cuffTrimMeta.rapport,
        gaugeSts: selectedYarn.gaugeSts,
        gaugeRows: selectedYarn.gaugeRows,
        gramsPerDm2: selectedYarn.gDm2,
        masterSpeedGH: selectedYarn.masterSpeedGH,
        kEdge: K_EDGE_TRIM,
        shaping: buildShapingText("cuff-right", measurements, cuffTrimMeta.label),
        meterRatio,
      }),
    );
  }

  if (state.details.neckTrim && necklineTrim.pattern !== "none") {
    sections.push(
      createSection({
        id: "neck-trim",
        zone: "neckline",
        widthCm: collarCircumference,
        lengthCm: measurements.neckTrimHeight,
        areaDm2: neckTrimArea,
        patternLabel: necklineTrimMeta.label,
        patternMultiplier: necklineTrimMeta.yarn,
        kSpeed: necklineTrimMeta.kSpeed,
        colorMultiplier: 1,
        rapportMultiple: necklineTrimMeta.rapport,
        gaugeSts: selectedYarn.gaugeSts,
        gaugeRows: selectedYarn.gaugeRows,
        gramsPerDm2: selectedYarn.gDm2,
        masterSpeedGH: selectedYarn.masterSpeedGH,
        kEdge: K_EDGE_COLLAR,
        shaping: buildShapingText("neck-trim", measurements, necklineTrimMeta.label),
        meterRatio,
      }),
    );
  }

  return sections;
};

const buildCalculationInput = (
  sections: CalculationSection[],
  state: SweaterEditorState,
  selectedYarn: YarnProfile,
): CalculationInput => {
  const totalAreaDm2 = round2(sections.reduce((sum, section) => sum + section.areaDm2, 0));
  return {
    sections,
    totalAreaDm2,
    // f_waste = 0.10 (10%) — фиксированный технологический запас (ВКР, формула (5))
    reserveFactor: 1.10,
    pricePerSkein: selectedYarn.pricePerSkein,
    skeinWeightG: selectedYarn.skeinWeightG,
    metersPerSkein: selectedYarn.metersPerSkein,
    laborRatePerHour: state.production.laborRatePerHour,
    overheadCost: state.production.overheadCost,
    markupPercent: state.production.markupPercent,
  };
};

const buildCalculationPreview = (
  sections: CalculationSection[],
  calculationInput: CalculationInput,
  selectedYarn: YarnProfile,
): CalculationPreview => {
  const rawGrams = sections.reduce((sum, section) => sum + section.grams, 0);
  // Q_final = Q_base × (1 + f_waste), f_waste = 0.10 (формула (5) ВКР)
  const totalGrams = Math.ceil(rawGrams * calculationInput.reserveFactor);
  const totalMeters = Math.round(totalGrams * (calculationInput.metersPerSkein / calculationInput.skeinWeightG));
  const skeins = Math.ceil(totalGrams / calculationInput.skeinWeightG);

  // T_knit — суммарное время вязания секций
  const laborHoursKnit = round2(sections.reduce((sum, section) => sum + section.hours, 0));
  // T_extra = 0.05 × T_knit — дополнительное время на финишные операции (ВКР, раздел 2.2.4)
  // T_total = T_knit + T_extra = T_knit × 1.05 (формула (7))
  const laborHours = round2(laborHoursKnit * 1.05);

  const yarnCost = skeins * calculationInput.pricePerSkein;
  const workCost = Math.round(laborHours * calculationInput.laborRatePerHour);
  // C_d = 5% от стоимости пряжи — накладные расходы (упаковка, фурнитура) (ВКР, формула (8))
  const overheadCost = calculationInput.overheadCost;
  // Cost = C_yarn + C_work + C_d (формула (9))
  const baseCost = yarnCost + workCost + overheadCost;
  // Price = Cost × (1 + markup) (формула (10))
  const estimatedPrice = Math.round(baseCost * (1 + calculationInput.markupPercent / 100));
  const confidence = round1(
    clamp(
      0.86 - Math.max(0, (selectedYarn.textureScale - 18) * 0.004),
      0.65,
      0.92,
    ),
  );

  return {
    materialGrams: totalGrams,
    materialMeters: totalMeters,
    skeins,
    laborHours,
    yarnCost,
    workCost,
    overheadCost,
    baseCost,
    estimatedPrice,
    reserveFactor: calculationInput.reserveFactor,
    confidence,
  };
};

const buildDerivedSummary = (
  state: SweaterEditorState,
  selectedYarn: YarnProfile,
  measurements: MeasurementSnapshot,
) => {
  const bodyZone = state.pattern.zones.body;
  const hasSeparateCollar = state.collarStyle === "mock-neck" || state.collarStyle === "turtleneck";
  const zonesAreMixed =
    state.pattern.zones.sleeves.preset !== bodyZone.preset ||
    state.pattern.zones.sleeves.colorMode !== bodyZone.colorMode ||
    (hasSeparateCollar &&
      (state.pattern.zones.collar.preset !== bodyZone.preset ||
        state.pattern.zones.collar.colorMode !== bodyZone.colorMode));

  return {
    title: `${state.sizePreset} / ${silhouetteFitLabel[state.silhouette]}`,
    fitLabel: silhouetteFitLabel[state.silhouette],
    necklineLabel: necklineLabels[state.collarStyle],
    paletteLabel: zonesAreMixed
      ? "Зональные узоры"
      : describeZonePattern(bodyZone.preset, bodyZone.colorMode),
    yarnLabel: selectedYarn.name,
    needleLabel: `${measurements.needleSizeMm} мм`,
  };
};

const buildKnittingMap = (
  sections: CalculationSection[],
  measurements: MeasurementSnapshot,
  selectedYarn: YarnProfile,
) =>
  sections.map((section) => ({
    id: section.id,
    label: section.label,
    zone: section.zone,
    patternLabel: section.patternLabel,
    needleSizeMm: measurements.needleSizeMm,
    gaugeSts: selectedYarn.gaugeSts,
    gaugeRows: selectedYarn.gaugeRows,
    widthCm: section.widthCm,
    lengthCm: section.lengthCm,
    rawStitches: section.rawStitches,
    adjustedStitches: section.adjustedStitches,
    rapportMultiple: section.rapportMultiple,
    rows: section.rows,
    shaping: section.shaping,
    yarnGrams: section.grams,
    yarnMeters: section.meters,
  }));

export const buildDerivedState = (state: SweaterEditorState): DerivedState => {
  const selectedYarn = getSelectedYarnProfileById(state.yarnProfileId);
  const measurements = deriveMeasurements(state, selectedYarn);
  const sections = buildCalculationSections(state, measurements, selectedYarn);
  const calculationInput = buildCalculationInput(sections, state, selectedYarn);
  const calculationPreview = buildCalculationPreview(sections, calculationInput, selectedYarn);
  const knittingMap = buildKnittingMap(sections, measurements, selectedYarn);

  return {
    measurements,
    makerSpec: {
      construction: state.construction,
      silhouette: state.silhouette,
      sleeveStyle: state.sleeveStyle,
      collarStyle: state.collarStyle,
      stitch: state.pattern.stitch,
      colorMode: state.pattern.colorMode,
      yarnProfile: state.yarnProfileId,
      details: state.details,
      measurements,
      patternZones: state.pattern.zones,
      trimZones: state.pattern.trims,
      production: state.production,
    },
    calculationInput,
    calculationPreview,
    sectionBreakdown: sections,
    knittingMap,
    selectedYarn,
    summary: buildDerivedSummary(state, selectedYarn, measurements),
  };
};

const buildValidationState = (notes: string[]): ValidationState => ({
  notes,
  ranges: {
    "body.length": RANGE_LIMITS.body.length,
    "body.chestWidth": RANGE_LIMITS.body.chestWidth,
    "body.hemWidth": RANGE_LIMITS.body.hemWidth,
    "body.shoulderWidth": RANGE_LIMITS.body.shoulderWidth,
    "body.armholeDepth": RANGE_LIMITS.body.armholeDepth,
    "body.hemRibHeight": RANGE_LIMITS.body.hemRibHeight,
    "sleeves.length": RANGE_LIMITS.sleeves.length,
    "sleeves.upperArmWidth": RANGE_LIMITS.sleeves.upperArmWidth,
    "sleeves.cuffWidth": RANGE_LIMITS.sleeves.cuffWidth,
    "sleeves.cuffHeight": RANGE_LIMITS.sleeves.cuffHeight,
    "collar.necklineWidth": RANGE_LIMITS.collar.necklineWidth,
    "collar.necklineDepth": RANGE_LIMITS.collar.necklineDepth,
    "collar.collarHeight": RANGE_LIMITS.collar.collarHeight,
    "collar.ribHeight": RANGE_LIMITS.collar.ribHeight,
    "collar.collarFit": RANGE_LIMITS.collar.collarFit,
    "collar.neckTrimHeight": RANGE_LIMITS.collar.neckTrimHeight,
    "production.needleSizeMm": RANGE_LIMITS.production.needleSizeMm,
    "production.overheadCost": RANGE_LIMITS.production.overheadCost,
    "production.markupPercent": RANGE_LIMITS.production.markupPercent,
    "production.laborRatePerHour": RANGE_LIMITS.production.laborRatePerHour,
    "details.pocketWidth": RANGE_LIMITS.details.pocketWidth,
    "details.pocketHeight": RANGE_LIMITS.details.pocketHeight,
    "details.accentPanelWidth": RANGE_LIMITS.details.accentPanelWidth,
    "details.accentPanelHeight": RANGE_LIMITS.details.accentPanelHeight,
    fitEase: RANGE_LIMITS.fitEase,
  },
});

export const sanitizeState = (rawState: SweaterEditorState): SweaterEditorState => {
  const notes: string[] = [];

  const body = {
    length: clamp(rawState.body.length, RANGE_LIMITS.body.length.min, RANGE_LIMITS.body.length.max),
    chestWidth: clamp(rawState.body.chestWidth, RANGE_LIMITS.body.chestWidth.min, RANGE_LIMITS.body.chestWidth.max),
    hemWidth: clamp(rawState.body.hemWidth, RANGE_LIMITS.body.hemWidth.min, RANGE_LIMITS.body.hemWidth.max),
    shoulderWidth: clamp(
      rawState.body.shoulderWidth,
      RANGE_LIMITS.body.shoulderWidth.min,
      RANGE_LIMITS.body.shoulderWidth.max,
    ),
    armholeDepth: clamp(
      rawState.body.armholeDepth,
      RANGE_LIMITS.body.armholeDepth.min,
      RANGE_LIMITS.body.armholeDepth.max,
    ),
    hemRibHeight: clamp(
      rawState.body.hemRibHeight,
      RANGE_LIMITS.body.hemRibHeight.min,
      RANGE_LIMITS.body.hemRibHeight.max,
    ),
  };

  const sleeves = {
    length: clamp(rawState.sleeves.length, RANGE_LIMITS.sleeves.length.min, RANGE_LIMITS.sleeves.length.max),
    upperArmWidth: clamp(
      rawState.sleeves.upperArmWidth,
      RANGE_LIMITS.sleeves.upperArmWidth.min,
      RANGE_LIMITS.sleeves.upperArmWidth.max,
    ),
    cuffWidth: clamp(rawState.sleeves.cuffWidth, RANGE_LIMITS.sleeves.cuffWidth.min, RANGE_LIMITS.sleeves.cuffWidth.max),
    cuffHeight: clamp(
      rawState.sleeves.cuffHeight,
      RANGE_LIMITS.sleeves.cuffHeight.min,
      RANGE_LIMITS.sleeves.cuffHeight.max,
    ),
  };

  const collar = {
    necklineWidth: clamp(
      rawState.collar.necklineWidth,
      RANGE_LIMITS.collar.necklineWidth.min,
      RANGE_LIMITS.collar.necklineWidth.max,
    ),
    necklineDepth: clamp(
      rawState.collar.necklineDepth,
      RANGE_LIMITS.collar.necklineDepth.min,
      RANGE_LIMITS.collar.necklineDepth.max,
    ),
    collarHeight: clamp(
      rawState.collar.collarHeight,
      RANGE_LIMITS.collar.collarHeight.min,
      RANGE_LIMITS.collar.collarHeight.max,
    ),
    ribHeight: clamp(rawState.collar.ribHeight, RANGE_LIMITS.collar.ribHeight.min, RANGE_LIMITS.collar.ribHeight.max),
    collarFit: clamp(rawState.collar.collarFit, RANGE_LIMITS.collar.collarFit.min, RANGE_LIMITS.collar.collarFit.max),
    neckTrimHeight: clamp(
      rawState.collar.neckTrimHeight,
      RANGE_LIMITS.collar.neckTrimHeight.min,
      RANGE_LIMITS.collar.neckTrimHeight.max,
    ),
  };

  const makerLevel = getOptionByValue(
    MAKER_LEVELS,
    rawState.production.makerLevel,
    MAKER_LEVELS[0],
  );
  const timeline = getOptionByValue(
    PRODUCTION_TIMELINES,
    rawState.production.timeline,
    PRODUCTION_TIMELINES[0],
  );
  const packaging = getOptionByValue(
    PACKAGING_OPTIONS,
    rawState.production.packaging,
    PACKAGING_OPTIONS[1],
  );

  const production: ProductionSettings = {
    needleSizeMm: clamp(
      rawState.production.needleSizeMm,
      RANGE_LIMITS.production.needleSizeMm.min,
      RANGE_LIMITS.production.needleSizeMm.max,
    ),
    makerLevel: makerLevel.value,
    timeline: timeline.value,
    packaging: packaging.value,
    overheadCost: packaging.overheadCost,
    markupPercent: timeline.markupPercent,
    laborRatePerHour: makerLevel.laborRatePerHour,
  };

  const details = {
    ...DEFAULT_DETAILS,
    ...rawState.details,
    hemRib: Boolean(rawState.details.hemRib),
    cuffs: Boolean(rawState.details.cuffs),
    pockets: Boolean(rawState.details.pockets),
    neckTrim: Boolean(rawState.details.neckTrim),
    accentPanel: Boolean(rawState.details.accentPanel),
    pocketWidth: clamp(
      finiteOr(rawState.details.pocketWidth, DEFAULT_DETAILS.pocketWidth),
      RANGE_LIMITS.details.pocketWidth.min,
      RANGE_LIMITS.details.pocketWidth.max,
    ),
    pocketHeight: clamp(
      finiteOr(rawState.details.pocketHeight, DEFAULT_DETAILS.pocketHeight),
      RANGE_LIMITS.details.pocketHeight.min,
      RANGE_LIMITS.details.pocketHeight.max,
    ),
    pocketColor: /^#[0-9a-f]{6}$/i.test(rawState.details.pocketColor ?? "")
      ? rawState.details.pocketColor
      : DEFAULT_DETAILS.pocketColor,
    accentPanelColor: /^#[0-9a-f]{6}$/i.test(rawState.details.accentPanelColor ?? "")
      ? rawState.details.accentPanelColor
      : DEFAULT_DETAILS.accentPanelColor,
    accentPanelWidth: clamp(
      finiteOr(rawState.details.accentPanelWidth, DEFAULT_DETAILS.accentPanelWidth),
      RANGE_LIMITS.details.accentPanelWidth.min,
      RANGE_LIMITS.details.accentPanelWidth.max,
    ),
    accentPanelHeight: clamp(
      finiteOr(rawState.details.accentPanelHeight, DEFAULT_DETAILS.accentPanelHeight),
      RANGE_LIMITS.details.accentPanelHeight.min,
      RANGE_LIMITS.details.accentPanelHeight.max,
    ),
  };

  const fitEase = clamp(rawState.fitEase, RANGE_LIMITS.fitEase.min, RANGE_LIMITS.fitEase.max);
  const pattern = clonePatternDefaults(rawState.pattern);

  defaultZoneOrder.forEach((zone) => {
    pattern.zones[zone].stripeCount = clamp(
      pattern.zones[zone].stripeCount,
      RANGE_LIMITS.pattern.stripeCount.min,
      RANGE_LIMITS.pattern.stripeCount.max,
    );
    pattern.zones[zone].stripeDirection =
      pattern.zones[zone].stripeDirection === "vertical" ? "vertical" : "horizontal";
    pattern.zones[zone].stripeWidth = clamp(
      finiteOr(pattern.zones[zone].stripeWidth, DEFAULT_PATTERN.zones[zone].stripeWidth),
      RANGE_LIMITS.pattern.stripeWidth.min,
      RANGE_LIMITS.pattern.stripeWidth.max,
    );
    pattern.zones[zone].textureScale = clamp(
      pattern.zones[zone].textureScale,
      RANGE_LIMITS.pattern.textureScale.min,
      RANGE_LIMITS.pattern.textureScale.max,
    );
  });
  defaultTrimOrder.forEach((trim) => {
    pattern.trims[trim].textureScale = clamp(
      pattern.trims[trim].textureScale,
      RANGE_LIMITS.pattern.textureScale.min,
      RANGE_LIMITS.pattern.textureScale.max,
    );
  });

  if (sleeves.cuffWidth > sleeves.upperArmWidth) {
    sleeves.cuffWidth = sleeves.upperArmWidth;
    notes.push("Манжета не может быть шире обхвата вокруг плеча.");
  }

  const maxNeckWidth = Math.max(RANGE_LIMITS.collar.necklineWidth.min, body.shoulderWidth - 4);
  if (collar.necklineWidth > maxNeckWidth) {
    collar.necklineWidth = maxNeckWidth;
    notes.push("Ширина горловины ограничена линией плеч.");
  }

  if (rawState.silhouette === "fitted" && body.hemWidth > body.chestWidth + 2) {
    body.hemWidth = body.chestWidth + 2;
    notes.push("Для приталенного силуэта низ ограничен близко к груди.");
  }

  if (rawState.construction === "drop-shoulder" && body.armholeDepth < 20) {
    body.armholeDepth = 20;
    notes.push("Для спущенного плеча автоматически увеличена глубина проймы.");
  }

  if (collar.collarFit + collar.necklineWidth > body.shoulderWidth - 1) {
    collar.collarFit = Math.max(-3, body.shoulderWidth - 1 - collar.necklineWidth);
    notes.push("Посадка воротника ограничена шириной плеч.");
  }

  if (rawState.silhouette === "cropped" && body.length > 62) {
    body.length = 62;
    notes.push("Укороченный силуэт ограничен по длине.");
  }

  const selectedYarn = getSelectedYarnProfileById(rawState.yarnProfileId);
  if (!Number.isFinite(production.needleSizeMm) || production.needleSizeMm === 0) {
    production.needleSizeMm = pickDefaultNeedleSize(selectedYarn);
  }

  const nextState: SweaterEditorState = {
    ...rawState,
    fitEase,
    body,
    sleeves,
    collar,
    details,
    pattern,
    production,
    validation: buildValidationState(notes),
    derived: rawState.derived,
  };

  nextState.derived = buildDerivedState(nextState);

  return nextState;
};

export const createStateFromPreset = (
  preset: SizePreset,
  mode: SweaterMode,
): Omit<SweaterEditorState, "validation" | "derived"> => {
  const sizeBase = SIZE_BASES[preset];
  const yarnProfileId = mode === "template" ? "lanagold-aran" : "cotton-clean";
  const selectedYarn = getSelectedYarnProfileById(yarnProfileId);
  const production = {
    ...DEFAULT_PRODUCTION,
    needleSizeMm: pickDefaultNeedleSize(selectedYarn),
  };
  const basePattern =
    mode === "template"
      ? DEFAULT_PATTERN
      : {
          ...DEFAULT_PATTERN,
          primaryColor: "#A86A49",
          secondaryColor: "#DAB59A",
          accentColor: "#6E4330",
          zones: {
            body: { ...DEFAULT_PATTERN.zones.body, primaryColor: "#A86A49", secondaryColor: "#DAB59A", accentColor: "#6E4330" },
            sleeves: { ...DEFAULT_PATTERN.zones.sleeves, primaryColor: "#A86A49", secondaryColor: "#DAB59A", accentColor: "#6E4330" },
            collar: { ...DEFAULT_PATTERN.zones.collar, primaryColor: "#9F6545", secondaryColor: "#D7B395", accentColor: "#6B402D" },
          },
          trims: {
            hem: { ...DEFAULT_PATTERN.trims.hem, primaryColor: "#9F6545", secondaryColor: "#D7B395" },
            cuffs: { ...DEFAULT_PATTERN.trims.cuffs, primaryColor: "#9F6545", secondaryColor: "#D7B395" },
            neckline: { ...DEFAULT_PATTERN.trims.neckline, primaryColor: "#9F6545", secondaryColor: "#D7B395" },
          },
        };

  return {
    mode,
    view: "front",
    sizePreset: preset,
    fitEase: mode === "template" ? 8 : 4,
    construction: "set-in",
    silhouette: "classic",
    sleeveStyle: "tapered",
    collarStyle: "crew",
    activePart: "body",
    body: {
      ...DEFAULT_BODY_TEMPLATE,
      length: sizeBase.length,
      chestWidth: sizeBase.chestWidth,
      hemWidth: sizeBase.hemWidth,
      shoulderWidth: sizeBase.shoulderWidth,
      armholeDepth: sizeBase.armholeDepth,
      hemRibHeight: sizeBase.hemRibHeight,
    },
    sleeves: {
      ...DEFAULT_SLEEVES_TEMPLATE,
      length: Math.round(sizeBase.length * 0.96),
      upperArmWidth: sizeBase.upperArmWidth,
      cuffWidth: sizeBase.cuffWidth,
    },
    collar: {
      ...DEFAULT_COLLAR_TEMPLATE,
      necklineWidth: sizeBase.necklineWidth,
      necklineDepth: mode === "template" ? 9 : 7,
      collarHeight: mode === "template" ? 7 : DEFAULT_COLLAR_TEMPLATE.collarHeight,
    },
    details:
      mode === "template"
        ? { ...DEFAULT_DETAILS }
        : {
            ...DEFAULT_DETAILS,
            hemRib: true,
            cuffs: true,
            pockets: false,
            neckTrim: true,
            accentPanel: false,
          },
    pattern: clonePatternDefaults(basePattern),
    yarnProfileId,
    production,
  };
};

export const createInitialState = (preset: SizePreset = "M", mode: SweaterMode = "template"): SweaterEditorState => {
  const baseState = createStateFromPreset(preset, mode);
  const initialState: SweaterEditorState = {
    ...baseState,
    validation: buildValidationState([]),
    derived: {} as DerivedState,
  };

  return sanitizeState(initialState);
};
