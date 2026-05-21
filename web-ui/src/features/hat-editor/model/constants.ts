import type { HatEditorState, HatMeasurements, HatSizePreset } from "./types";
import { DEFAULT_PRODUCTION, YARN_PROFILES } from "../../sweater-editor/model/constants";

export const HAT_PX_PER_CM = 5;

// Standard size presets: head circumference + hat height
export const HAT_SIZE_BASES: Record<HatSizePreset, HatMeasurements> = {
  XS: { headCircumference: 50, height: 20, brimHeight: 4 },
  S:  { headCircumference: 52, height: 21, brimHeight: 4 },
  M:  { headCircumference: 56, height: 23, brimHeight: 5 },
  L:  { headCircumference: 58, height: 24, brimHeight: 5 },
  XL: { headCircumference: 60, height: 25, brimHeight: 6 },
};

export const HAT_RANGE_LIMITS = {
  headCircumference: { min: 46, max: 64 },
  height: { min: 14, max: 32 },
  brimHeight: { min: 0, max: 12 },
} as const;

export const DEFAULT_HAT_PATTERN: HatEditorState["pattern"] = {
  preset: "stockinette",
  colorMode: "solid",
  primaryColor: "#B7724D",
  secondaryColor: "#D8B091",
  accentColor: "#7E5034",
  stripeCount: 4,
  stripeDirection: "horizontal",
  stripeWidth: 60,
  brimPattern: "rib-2x2",
  brimColor: "#AA6946",
  brimSecondaryColor: "#D7B292",
};

export const createHatInitialState = (preset: HatSizePreset = "M"): HatEditorState => {
  const measurements = { ...HAT_SIZE_BASES[preset] };
  const yarn = YARN_PROFILES[0];

  const circumCm = measurements.headCircumference;
  const halfCircCm = circumCm / 2;
  const heightCm = measurements.height;
  const brimCm = measurements.brimHeight;
  const bodyAreaDm2 = (halfCircCm / 10) * (heightCm / 10) * 2; // both sides
  const brimAreaDm2 = (halfCircCm / 10) * (brimCm / 10) * 2;
  // Crown: rough approximation (half sphere surface ≈ 2π r² / 2 ≈ circumference²/(4π))
  const crownAreaDm2 = (circumCm * circumCm) / (4 * Math.PI * 100);
  const totalAreaDm2 = (bodyAreaDm2 + brimAreaDm2 + crownAreaDm2) * 1.12;

  const grams = totalAreaDm2 * yarn.gDm2;
  const meters = grams * (yarn.metersPerSkein / yarn.skeinWeightG);
  const skeins = Math.ceil((grams / yarn.skeinWeightG) * 1.1);
  const yarnCost = skeins * yarn.pricePerSkein;
  const laborHours = (totalAreaDm2 / yarn.masterSpeedGH) * (grams / totalAreaDm2);
  const workCost = laborHours * DEFAULT_PRODUCTION.laborRatePerHour;
  const overheadCost = DEFAULT_PRODUCTION.overheadCost;
  const baseCost = yarnCost + workCost + overheadCost;
  const estimatedPrice = baseCost * (1 + DEFAULT_PRODUCTION.markupPercent / 100);

  return {
    sizePreset: preset,
    crownStyle: "rounded",
    brimStyle: "fold",
    measurements,
    pattern: DEFAULT_HAT_PATTERN,
    yarnProfileId: yarn.id,
    production: DEFAULT_PRODUCTION,
    calculation: {
      circumferenceCm: circumCm,
      heightCm,
      brimHeightCm: brimCm,
      totalAreaDm2,
      grams: Math.round(grams),
      meters: Math.round(meters),
      skeins,
      yarnCost: Math.round(yarnCost),
      laborHours: Math.round(laborHours * 10) / 10,
      workCost: Math.round(workCost),
      overheadCost,
      baseCost: Math.round(baseCost),
      estimatedPrice: Math.round(estimatedPrice),
    },
  };
};
