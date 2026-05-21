// Hat editor domain types.
// Follows the same patterns as sweater-editor/model/types.ts.

import type { YarnProfileId, ProductionSettings } from "../../sweater-editor/model/types";

export type HatCrownStyle = "rounded" | "pointed" | "flat";
export type HatBrimStyle = "none" | "fold" | "roll" | "brim";
export type HatColorMode = "solid" | "stripes" | "color-block";
export type HatSizePreset = "XS" | "S" | "M" | "L" | "XL";
export type HatPatternPreset = "stockinette" | "rib-1x1" | "rib-2x2" | "seed" | "cable";
export type HatStripeDirection = "horizontal" | "vertical";

export type HatMeasurements = {
  headCircumference: number; // cm – hat circumference
  height: number;            // cm – body height (crown to brim start)
  brimHeight: number;        // cm – brim/cuff band height
};

export type HatPattern = {
  preset: HatPatternPreset;
  colorMode: HatColorMode;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  stripeCount: number;
  stripeDirection: HatStripeDirection;
  stripeWidth: number;   // % of stripe area
  brimPattern: HatPatternPreset;
  brimColor: string;
  brimSecondaryColor: string;
};

export type HatCalculation = {
  // Dimensions
  circumferenceCm: number;
  heightCm: number;
  brimHeightCm: number;
  totalAreaDm2: number;
  // Yarn
  grams: number;
  meters: number;
  skeins: number;
  // Cost
  yarnCost: number;
  laborHours: number;
  workCost: number;
  overheadCost: number;
  baseCost: number;
  estimatedPrice: number;
};

export type HatEditorState = {
  sizePreset: HatSizePreset;
  crownStyle: HatCrownStyle;
  brimStyle: HatBrimStyle;
  measurements: HatMeasurements;
  pattern: HatPattern;
  yarnProfileId: YarnProfileId;
  production: ProductionSettings;
  calculation: HatCalculation;
};

export type HatField = keyof HatMeasurements;
export type HatPatternField = keyof HatPattern;

export type HatAction =
  | { type: "set-size"; preset: HatSizePreset }
  | { type: "set-crown"; style: HatCrownStyle }
  | { type: "set-brim"; style: HatBrimStyle }
  | { type: "update-measurement"; field: HatField; value: number }
  | { type: "update-pattern"; field: HatPatternField; value: HatPattern[HatPatternField] }
  | { type: "set-yarn"; yarnProfileId: YarnProfileId }
  | { type: "update-production"; field: keyof ProductionSettings; value: ProductionSettings[keyof ProductionSettings] };
