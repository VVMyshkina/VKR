import { clamp } from "../../sweater-editor/model/calculations";
import { YARN_PROFILES } from "../../sweater-editor/model/constants";
import { createHatInitialState, HAT_RANGE_LIMITS, HAT_SIZE_BASES } from "./constants";
import type { HatAction, HatEditorState } from "./types";

/** Recalculate yarn + cost after any state mutation. */
const deriveCalculation = (state: HatEditorState): HatEditorState["calculation"] => {
  const yarn = YARN_PROFILES.find((p) => p.id === state.yarnProfileId) ?? YARN_PROFILES[0];
  const m = state.measurements;
  const halfCircCm = m.headCircumference / 2;
  const bodyAreaDm2 = (halfCircCm / 10) * (m.height / 10) * 2;
  const brimAreaDm2 = (halfCircCm / 10) * (m.brimHeight / 10) * 2;
  const crownAreaDm2 = (m.headCircumference * m.headCircumference) / (4 * Math.PI * 100);
  const totalAreaDm2 = (bodyAreaDm2 + brimAreaDm2 + crownAreaDm2) * 1.12;

  const grams = totalAreaDm2 * yarn.gDm2;
  const meters = grams * (yarn.metersPerSkein / yarn.skeinWeightG);
  const skeins = Math.ceil((grams / yarn.skeinWeightG) * 1.1);
  const yarnCost = skeins * yarn.pricePerSkein;
  const laborHours = (grams / yarn.masterSpeedGH);
  const workCost = laborHours * state.production.laborRatePerHour;
  const baseCost = yarnCost + workCost + state.production.overheadCost;
  const estimatedPrice = baseCost * (1 + state.production.markupPercent / 100);

  return {
    circumferenceCm: m.headCircumference,
    heightCm: m.height,
    brimHeightCm: m.brimHeight,
    totalAreaDm2: Math.round(totalAreaDm2 * 100) / 100,
    grams: Math.round(grams),
    meters: Math.round(meters),
    skeins,
    yarnCost: Math.round(yarnCost),
    laborHours: Math.round(laborHours * 10) / 10,
    workCost: Math.round(workCost),
    overheadCost: state.production.overheadCost,
    baseCost: Math.round(baseCost),
    estimatedPrice: Math.round(estimatedPrice),
  };
};

const clampMeasurements = (m: HatEditorState["measurements"]): HatEditorState["measurements"] => ({
  headCircumference: clamp(m.headCircumference, HAT_RANGE_LIMITS.headCircumference.min, HAT_RANGE_LIMITS.headCircumference.max),
  height: clamp(m.height, HAT_RANGE_LIMITS.height.min, HAT_RANGE_LIMITS.height.max),
  brimHeight: clamp(m.brimHeight, HAT_RANGE_LIMITS.brimHeight.min, HAT_RANGE_LIMITS.brimHeight.max),
});

export const hatEditorInitialState = createHatInitialState();

export const hatEditorReducer = (state: HatEditorState, action: HatAction): HatEditorState => {
  let next = state;

  switch (action.type) {
    case "set-size":
      next = { ...state, sizePreset: action.preset, measurements: { ...HAT_SIZE_BASES[action.preset] } };
      break;
    case "set-crown":
      next = { ...state, crownStyle: action.style };
      break;
    case "set-brim":
      next = { ...state, brimStyle: action.style };
      break;
    case "update-measurement":
      next = { ...state, measurements: clampMeasurements({ ...state.measurements, [action.field]: action.value }) };
      break;
    case "update-pattern":
      next = { ...state, pattern: { ...state.pattern, [action.field]: action.value } };
      break;
    case "set-yarn":
      next = { ...state, yarnProfileId: action.yarnProfileId };
      break;
    case "update-production":
      next = { ...state, production: { ...state.production, [action.field]: action.value } as HatEditorState["production"] };
      break;
    default:
      return state;
  }

  return { ...next, calculation: deriveCalculation(next) };
};
