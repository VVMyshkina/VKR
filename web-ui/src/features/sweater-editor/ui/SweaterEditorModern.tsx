import { useEffect, useMemo, useReducer, useState } from "react";
import type { CSSProperties } from "react";
import { buildGarmentShell3D } from "../geometry/buildGarmentShell3D";
import { SweaterCanvas } from "../render/SweaterCanvas";
import { SweaterWebGLCanvas } from "../render/SweaterWebGLCanvas";
import {
  COLLAR_STYLES,
  COLOR_MODES,
  CONSTRUCTIONS,
  MAKER_LEVELS,
  MODES,
  PACKAGING_OPTIONS,
  PATTERN_PRESETS,
  PART_TITLES,
  PRODUCTION_TIMELINES,
  SILHOUETTES,
  SIZE_BASES,
  STRIPE_DIRECTIONS,
  SWEATER_VIEWS,
  TRIM_PATTERNS,
  YARN_PROFILES,
} from "../model/constants";
import { sweaterEditorInitialState, sweaterEditorReducer } from "../model/reducer";
import type {
  PatternZoneId,
  SweaterAction,
  SweaterEditorState,
  SweaterPart,
  TrimZoneId,
} from "../model/types";

// Modern UI-shell редактора. Здесь нет формул геометрии: компонент собирает
// inspector, диспатчит actions в reducer и выбирает SVG/WebGL renderer по view.

type InspectorSectionId =
  | "model"
  | "view"
  | "size"
  | "fit"
  | "part"
  | "body"
  | "sleeves"
  | "collar"
  | "details"
  | "yarn"
  | "pattern"
  | "summary";

const DEFAULT_OPEN_SECTIONS: Record<InspectorSectionId, boolean> = {
  model: true,
  view: true,
  size: true,
  fit: true,
  part: true,
  body: false,
  sleeves: false,
  collar: false,
  details: false,
  yarn: false,
  pattern: false,
  summary: true,
};

const PART_SECTIONS: SweaterPart[] = ["body", "sleeves", "collar", "details"];

const PART_DESCRIPTIONS: Record<SweaterPart, string> = {
  body: "Корпус, посадка и базовые пропорции.",
  sleeves: "Длина, объём и манжеты рукавов.",
  collar: "Вырез, высота воротника и посадка.",
  details: "Манжеты, карманы и декоративные зоны.",
};

// Универсальная секция inspector с поддержкой accordion-состояния.
const Section: React.FC<{
  title: string;
  description?: string;
  children: React.ReactNode;
  collapsible?: boolean;
  isOpen?: boolean;
  isActive?: boolean;
  onToggle?: () => void;
}> = ({ title, description, children, collapsible = false, isOpen = true, isActive = false, onToggle }) => (
  <section
    className={`sweater-editor__section ${collapsible ? "is-collapsible" : ""} ${isOpen ? "is-open" : ""} ${isActive ? "is-active" : ""}`}
  >
    {collapsible ? (
      <button type="button" className="sweater-editor__section-toggle" onClick={onToggle} aria-expanded={isOpen}>
        <div className="sweater-editor__section-header">
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        <span className="sweater-editor__section-icon" aria-hidden="true">
          {isOpen ? "−" : "+"}
        </span>
      </button>
    ) : (
      <div className="sweater-editor__section-header">
        <h3>{title}</h3>
        {description ? <p>{description}</p> : null}
      </div>
    )}
    {(!collapsible || isOpen) && <div className="sweater-editor__section-content">{children}</div>}
  </section>
);

// Segmented control для enum-параметров: вид, размер, силуэт, тип воротника и т.д.
const SegmentedButtons = <T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  columns = 2,
  compact = false,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  columns?: number;
  compact?: boolean;
}) => (
  <div
    className={`sweater-editor__segmented ${compact ? "is-compact" : ""}`}
    role="group"
    aria-label={ariaLabel}
    style={{ "--segment-columns": columns } as CSSProperties}
  >
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        className={option.value === value ? "is-active" : ""}
        onClick={() => onChange(option.value)}
        aria-pressed={option.value === value}
      >
        {option.label}
      </button>
    ))}
  </div>
);

// Числовой контрол синхронизирует input и range-slider для мерок в сантиметрах.
const NumericControl: React.FC<{
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  step?: number;
  onChange: (next: number) => void;
}> = ({ label, description, value, min, max, unit, step = 1, onChange }) => {
  const [draftValue, setDraftValue] = useState(() => String(value));

  useEffect(() => {
    setDraftValue(String(value));
  }, [value]);

  const normalizeDraft = (rawValue: string) => rawValue.replace(",", ".").trim();
  const isNumericDraft = (rawValue: string) => /^-?\d*([.,]\d*)?$/.test(rawValue);
  const handleChange = (rawValue: string) => {
    if (isNumericDraft(rawValue)) {
      setDraftValue(rawValue);
    }
  };
  const commitDraft = () => {
    const normalizedValue = normalizeDraft(draftValue);

    if (normalizedValue === "" || normalizedValue === "-" || normalizedValue === "." || normalizedValue === "-.") {
      setDraftValue(String(value));
      return;
    }

    const nextValue = Number(normalizedValue);

    if (!Number.isFinite(nextValue)) {
      setDraftValue(String(value));
      return;
    }

    onChange(nextValue);
  };

  const formatBound = (bound: number) => `${bound}${unit ? ` ${unit}` : ""}`;

  return (
    <label className="sweater-editor__control">
      <div className="sweater-editor__control-top">
        <div className="sweater-editor__control-copy">
          <span className="sweater-editor__control-label">{label}</span>
          <span className="sweater-editor__control-description">{description}</span>
        </div>
        <div className="sweater-editor__value-wrap">
          <input
            type="text"
            inputMode="decimal"
            value={draftValue}
            onChange={(event) => handleChange(event.target.value)}
            onBlur={commitDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                commitDraft();
                event.currentTarget.blur();
              }

              if (event.key === "Escape") {
                setDraftValue(String(value));
                event.currentTarget.blur();
              }
            }}
          />
          {unit ? <span className="sweater-editor__value-unit">{unit}</span> : null}
        </div>
      </div>
      <div className="sweater-editor__slider-shell">
        <input
          type="range"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
        />
      </div>
      <div className="sweater-editor__control-range-meta" aria-hidden="true">
        <span>{formatBound(min)}</span>
        <span>{formatBound(max)}</span>
      </div>
    </label>
  );
};

// Карточка-переключатель для бинарных деталей изделия.
const ToggleCard: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}> = ({ label, description, checked, onChange }) => (
  <button
    type="button"
    className={`sweater-editor__toggle-card ${checked ? "is-active" : ""}`}
    onClick={onChange}
    aria-pressed={checked}
  >
    <span>{label}</span>
    <small>{description}</small>
  </button>
);

// Цветовой контрол обновляет hex-палитру pattern state.
const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ label, value, onChange }) => (
  <label className="sweater-editor__color-field">
    <span>{label}</span>
    <div className="sweater-editor__color-input-shell">
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      <code>{value.toUpperCase()}</code>
    </div>
  </label>
);

const formatMoney = (value: number) =>
  `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;

const PatternZoneEditor: React.FC<{
  title: string;
  description: string;
  zone: PatternZoneId;
  state: SweaterEditorState;
  dispatch: React.Dispatch<SweaterAction>;
  disabled?: boolean;
  disabledReason?: string;
}> = ({ title, description, zone, state, dispatch, disabled = false, disabledReason }) => {
  const pattern = state.pattern.zones[zone];

  return (
    <div className="sweater-editor__control">
      <div className="sweater-editor__control-copy">
        <span className="sweater-editor__control-label">{title}</span>
        <span className="sweater-editor__control-description">{description}</span>
      </div>
      {disabled ? <p className="sweater-editor__inline-note">{disabledReason}</p> : null}
      {!disabled ? (
        <>
      <SegmentedButtons
        value={pattern.preset}
        options={PATTERN_PRESETS}
        ariaLabel={`${title} узор`}
        columns={2}
        onChange={(preset) => dispatch({ type: "update-pattern-zone", zone, field: "preset", value: preset })}
      />
      <SegmentedButtons
        value={pattern.colorMode}
        options={COLOR_MODES}
        ariaLabel={`${title} цветовая схема`}
        columns={3}
        onChange={(colorMode) => dispatch({ type: "update-pattern-zone", zone, field: "colorMode", value: colorMode })}
      />
      {pattern.colorMode === "stripes" ? (
        <>
          <SegmentedButtons
            value={pattern.stripeDirection}
            options={STRIPE_DIRECTIONS}
            ariaLabel={`${title} направление полос`}
            columns={2}
            compact
            onChange={(stripeDirection) =>
              dispatch({ type: "update-pattern-zone", zone, field: "stripeDirection", value: stripeDirection })
            }
          />
          <NumericControl
            label="Количество полос"
            description="Симметричное размещение по всей выбранной зоне."
            value={pattern.stripeCount}
            min={2}
            max={8}
            unit=""
            onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "stripeCount", value })}
          />
          <NumericControl
            label="Ширина полосы"
            description="Доля цветной полосы внутри каждого шага рисунка."
            value={pattern.stripeWidth}
            min={20}
            max={90}
            unit="%"
            onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "stripeWidth", value })}
          />
        </>
      ) : null}
      <NumericControl
        label="Масштаб фактуры"
        description="Увеличивает или уменьшает реальную текстуру пряжи в этой зоне."
        value={pattern.textureScale}
        min={0.6}
        max={1.6}
        unit="x"
        step={0.05}
        onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "textureScale", value })}
      />
      <div className="sweater-editor__color-grid">
        <ColorField
          label="Основной цвет"
          value={pattern.primaryColor}
          onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "primaryColor", value })}
        />
        <ColorField
          label="Второй цвет"
          value={pattern.secondaryColor}
          onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "secondaryColor", value })}
        />
        <ColorField
          label="Акцент"
          value={pattern.accentColor}
          onChange={(value) => dispatch({ type: "update-pattern-zone", zone, field: "accentColor", value })}
        />
      </div>
        </>
      ) : null}
    </div>
  );
};

const TrimPatternEditor: React.FC<{
  title: string;
  description: string;
  trim: TrimZoneId;
  state: SweaterEditorState;
  dispatch: React.Dispatch<SweaterAction>;
}> = ({ title, description, trim, state, dispatch }) => {
  const pattern = state.pattern.trims[trim];

  return (
    <div className="sweater-editor__control">
      <div className="sweater-editor__control-copy">
        <span className="sweater-editor__control-label">{title}</span>
        <span className="sweater-editor__control-description">{description}</span>
      </div>
      <SegmentedButtons
        value={pattern.pattern}
        options={TRIM_PATTERNS}
        ariaLabel={`${title} отделка`}
        columns={2}
        onChange={(value) => dispatch({ type: "update-trim-pattern", trim, field: "pattern", value })}
      />
      <NumericControl
        label="Масштаб отделки"
        description="Локальный размер текстуры в зоне отделки."
        value={pattern.textureScale}
        min={0.6}
        max={1.6}
        unit="x"
        step={0.05}
        onChange={(value) => dispatch({ type: "update-trim-pattern", trim, field: "textureScale", value })}
      />
      <div className="sweater-editor__color-grid">
        <ColorField
          label="Основной цвет"
          value={pattern.primaryColor}
          onChange={(value) => dispatch({ type: "update-trim-pattern", trim, field: "primaryColor", value })}
        />
        <ColorField
          label="Второй цвет"
          value={pattern.secondaryColor}
          onChange={(value) => dispatch({ type: "update-trim-pattern", trim, field: "secondaryColor", value })}
        />
      </div>
    </div>
  );
};

const getRange = (state: SweaterEditorState, key: keyof SweaterEditorState["validation"]["ranges"]) =>
  state.validation.ranges[key];

const getOptionLabel = <T extends string>(options: ReadonlyArray<{ value: T; label: string }>, value: T) =>
  options.find((option) => option.value === value)?.label ?? value;

const isPartSection = (sectionId: InspectorSectionId): sectionId is SweaterPart =>
  PART_SECTIONS.includes(sectionId as SweaterPart);

const sizeOptions = Object.keys(SIZE_BASES).map((size) => ({
  value: size as keyof typeof SIZE_BASES,
  label: size,
}));

const partOptions = (Object.keys(PART_TITLES) as SweaterPart[]).map((part) => ({
  value: part,
  label: PART_TITLES[part],
}));

// Главный компонент фичи: держит reducer state, memo'ит WebGL model и связывает
// выбор части на canvas с раскрытием нужной секции inspector.
export const SweaterEditor: React.FC = () => {
  const [state, dispatch] = useReducer(sweaterEditorReducer, sweaterEditorInitialState);
  const [openSections, setOpenSections] =
    useState<Record<InspectorSectionId, boolean>>(DEFAULT_OPEN_SECTIONS);

  // При выборе части оставляем открытой только связанную секцию параметров.
  const openPartSection = (part: SweaterPart) => {
    setOpenSections((current) => ({
      ...current,
      body: false,
      sleeves: false,
      collar: false,
      details: false,
      [part]: true,
    }));
  };

  // Общие секции переключаются независимо, а секции деталей работают как radio-accordion.
  const toggleSection = (sectionId: InspectorSectionId) => {
    setOpenSections((current) => {
      if (isPartSection(sectionId)) {
        const nextOpen = !current[sectionId];

        return {
          ...current,
          body: false,
          sleeves: false,
          collar: false,
          details: false,
          [sectionId]: nextOpen,
        };
      }

      return {
        ...current,
        [sectionId]: !current[sectionId],
      };
    });
  };

  // Единая точка выбора части: используется и canvas hit-test, и кнопками навигации.
  const selectPart = (part: SweaterPart) => {
    dispatch({ type: "set-active-part", part });
    openPartSection(part);
  };

  const constructionLabel = getOptionLabel(CONSTRUCTIONS, state.construction);
  const collarLabel = getOptionLabel(COLLAR_STYLES, state.collarStyle);
  const yarnLabel = state.derived.summary.yarnLabel;
  const activeYarn = state.derived.selectedYarn;
  const hasSeparateCollar = state.collarStyle === "mock-neck" || state.collarStyle === "turtleneck";
  const webGLModel = useMemo(() => buildGarmentShell3D(state), [state]);

  return (
    <div className="sweater-editor">
      <aside className="sweater-editor__inspector">
        <div className="sweater-editor__hero">
          <p className="sweater-editor__eyebrow">Конфигуратор изделия</p>
          <h1>Редактор свитера</h1>
          <p className="sweater-editor__lead">
            Обновлённый inspector собран как гибрид Apple-подобной спокойной панели и
            Material-подобной системы контролов: крупные поверхности, ясные состояния и
            компактные accordions вместо длинного списка ползунков.
          </p>
          <div className="sweater-editor__summary-card">
            <div className="sweater-editor__summary-head">
              <strong>{state.derived.summary.title}</strong>
              <span className="sweater-editor__summary-badge">{yarnLabel}</span>
            </div>
            <div className="sweater-editor__summary-meta">
              <span>{state.derived.summary.necklineLabel}</span>
              <span>{state.derived.summary.paletteLabel}</span>
              <span>{constructionLabel}</span>
              <span>{formatMoney(state.derived.calculationPreview.estimatedPrice)}</span>
            </div>
          </div>
        </div>

        <Section
          title="Базовая модель"
          description="Быстрый старт с готовой посадкой или нейтральный шаблон без декоративного шума."
          collapsible
          isOpen={openSections.model}
          onToggle={() => toggleSection("model")}
        >
          <div className="sweater-editor__mode-grid">
            {MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                className={`sweater-editor__mode-card ${state.mode === mode.value ? "is-active" : ""}`}
                onClick={() => dispatch({ type: "set-mode", mode: mode.value })}
                aria-pressed={state.mode === mode.value}
              >
                <strong>{mode.label}</strong>
                <span>{mode.description}</span>
              </button>
            ))}
          </div>
          <div className="sweater-editor__button-row">
            <button type="button" onClick={() => dispatch({ type: "reset-template" })}>
              Сбросить базовый
            </button>
            <button type="button" onClick={() => dispatch({ type: "reset-custom" })}>
              Сбросить нейтральный
            </button>
          </div>
        </Section>

        <Section
          title="Ракурс"
          description="Фронтальный SVG и общий WebGL 3D-просмотр с вращением модели."
          collapsible
          isOpen={openSections.view}
          onToggle={() => toggleSection("view")}
        >
          <SegmentedButtons
            value={state.view}
            options={SWEATER_VIEWS}
            ariaLabel="Выбор ракурса"
            columns={2}
            onChange={(view) => dispatch({ type: "set-view", view })}
          />
        </Section>

        <Section
          title="Размер"
          description="Размерная сетка даёт основу, а мерки ниже можно докрутить вручную под реальную модель."
          collapsible
          isOpen={openSections.size}
          onToggle={() => toggleSection("size")}
        >
          <SegmentedButtons
            value={state.sizePreset}
            options={sizeOptions}
            ariaLabel="Размерная сетка"
            columns={3}
            onChange={(preset) => dispatch({ type: "set-size-preset", preset })}
          />
          <NumericControl
            label="Прибавка на облегание"
            description="Справочная мерка посадки. Геометрия строится по введённым размерам без скрытой прибавки."
            value={state.fitEase}
            min={getRange(state, "fitEase").min}
            max={getRange(state, "fitEase").max}
            unit="см"
            onChange={(value) => dispatch({ type: "set-fit-ease", value })}
          />
        </Section>

        <Section
          title="Посадка"
          description="Силуэт и конструкция определяют общую форму корпуса и характер крепления рукавов."
          collapsible
          isOpen={openSections.fit}
          onToggle={() => toggleSection("fit")}
        >
          <SegmentedButtons
            value={state.silhouette}
            options={SILHOUETTES}
            ariaLabel="Силуэт"
            columns={2}
            onChange={(silhouette) => dispatch({ type: "set-silhouette", silhouette })}
          />
          <SegmentedButtons
            value={state.construction}
            options={CONSTRUCTIONS}
            ariaLabel="Конструкция"
            columns={2}
            onChange={(construction) => dispatch({ type: "set-construction", construction })}
          />
        </Section>

        <Section
          title="Часть изделия"
          description="Выберите деталь слева или прямо на канвасе. При выборе откроется нужный блок параметров."
          collapsible
          isOpen={openSections.part}
          onToggle={() => toggleSection("part")}
        >
          <div className="sweater-editor__part-grid">
            {partOptions.map((part) => (
              <button
                key={part.value}
                type="button"
                className={`sweater-editor__part-button ${state.activePart === part.value ? "is-active" : ""}`}
                onClick={() => selectPart(part.value)}
                aria-pressed={state.activePart === part.value}
              >
                <strong>{part.label}</strong>
                <span>{PART_DESCRIPTIONS[part.value]}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section
          title="Тело"
          description="Главные размеры корпуса, которые задают общий силуэт свитера."
          collapsible
          isOpen={openSections.body}
          isActive={state.activePart === "body"}
          onToggle={() => toggleSection("body")}
        >
          <NumericControl
            label="Длина изделия"
            description="Расстояние от плеча до нижней линии корпуса."
            value={state.body.length}
            min={getRange(state, "body.length").min}
            max={getRange(state, "body.length").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "length", value })}
          />
          <NumericControl
            label="Полуобхват груди"
            description="Финальная ширина корпуса по линии груди."
            value={state.body.chestWidth}
            min={getRange(state, "body.chestWidth").min}
            max={getRange(state, "body.chestWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "chestWidth", value })}
          />
          <NumericControl
            label="Полуобхват низа"
            description="Финальная ширина корпуса по нижней линии."
            value={state.body.hemWidth}
            min={getRange(state, "body.hemWidth").min}
            max={getRange(state, "body.hemWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "hemWidth", value })}
          />
          <NumericControl
            label="Ширина плеч"
            description="Ограничивает горловину и задаёт характер посадки по плечевому шву."
            value={state.body.shoulderWidth}
            min={getRange(state, "body.shoulderWidth").min}
            max={getRange(state, "body.shoulderWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "shoulderWidth", value })}
          />
          <NumericControl
            label="Высота нижней резинки"
            description="Отдельная высота отделки по низу, не связанная с воротником."
            value={state.body.hemRibHeight}
            min={getRange(state, "body.hemRibHeight").min}
            max={getRange(state, "body.hemRibHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "hemRibHeight", value })}
          />
        </Section>

        <Section
          title="Рукава"
          description="Длина, зона крепления и манжета рукава. Форма строится только по меркам и типу конструкции."
          collapsible
          isOpen={openSections.sleeves}
          isActive={state.activePart === "sleeves"}
          onToggle={() => toggleSection("sleeves")}
        >
          <NumericControl
            label="Длина рукава"
            description="Для реглана считается по нижней линии, для прямого кроя — от середины манжеты до середины AB."
            value={state.sleeves.length}
            min={getRange(state, "sleeves.length").min}
            max={getRange(state, "sleeves.length").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "length", value })}
          />
          <NumericControl
            label="Обхват вокруг плеча"
            description="Для реглана это перпендикуляр BC от точки B к верхней линии. Для прямого кроя — длина крепления AB."
            value={state.sleeves.upperArmWidth}
            min={getRange(state, "sleeves.upperArmWidth").min}
            max={getRange(state, "sleeves.upperArmWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "upperArmWidth", value })}
          />
          <NumericControl
            label="Обхват у манжета"
            description="Финальная ширина у кисти или нижней точки короткого рукава."
            value={state.sleeves.cuffWidth}
            min={getRange(state, "sleeves.cuffWidth").min}
            max={getRange(state, "sleeves.cuffWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "cuffWidth", value })}
          />
          <NumericControl
            label="Высота манжеты"
            description="Ширина резинки или отделочной зоны на рукаве."
            value={state.sleeves.cuffHeight}
            min={getRange(state, "sleeves.cuffHeight").min}
            max={getRange(state, "sleeves.cuffHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "cuffHeight", value })}
          />
        </Section>

        <Section
          title="Воротник"
          description="Горловина, высота и посадка воротника. Влияет на вырез и характер изделия."
          collapsible
          isOpen={openSections.collar}
          isActive={state.activePart === "collar"}
          onToggle={() => toggleSection("collar")}
        >
          <SegmentedButtons
            value={state.collarStyle}
            options={COLLAR_STYLES}
            ariaLabel="Тип воротника"
            columns={2}
            onChange={(collarStyle) => dispatch({ type: "set-collar-style", collarStyle })}
          />
          <NumericControl
            label="Ширина горловины"
            description="Ограничена линией плеч и определяет ширину выреза."
            value={state.collar.necklineWidth}
            min={getRange(state, "collar.necklineWidth").min}
            max={getRange(state, "collar.necklineWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "necklineWidth", value })}
          />
          <NumericControl
            label="Глубина горловины"
            description="Насколько низко опускается вырез по переду."
            value={state.collar.necklineDepth}
            min={getRange(state, "collar.necklineDepth").min}
            max={getRange(state, "collar.necklineDepth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "necklineDepth", value })}
          />
          <NumericControl
            label="Высота воротника"
            description="Высота стойки или гольфа над линией горловины."
            value={state.collar.collarHeight}
            min={getRange(state, "collar.collarHeight").min}
            max={getRange(state, "collar.collarHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "collarHeight", value })}
          />
          <NumericControl
            label="Высота резинки"
            description="Отделочная зона у основания воротника."
            value={state.collar.ribHeight}
            min={getRange(state, "collar.ribHeight").min}
            max={getRange(state, "collar.ribHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "ribHeight", value })}
          />
          <NumericControl
            label="Высота обвязки горловины"
            description="Отдельная высота trim-зоны по линии горловины."
            value={state.collar.neckTrimHeight}
            min={getRange(state, "collar.neckTrimHeight").min}
            max={getRange(state, "collar.neckTrimHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "neckTrimHeight", value })}
          />
          <NumericControl
            label="Посадка воротника"
            description="Сдвиг ширины воротника относительно базовой линии горловины."
            value={state.collar.collarFit}
            min={getRange(state, "collar.collarFit").min}
            max={getRange(state, "collar.collarFit").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "collarFit", value })}
          />
        </Section>

        <Section
          title="Детали"
          description="Включение дополнительных модулей без ручного вмешательства в основную геометрию."
          collapsible
          isOpen={openSections.details}
          isActive={state.activePart === "details"}
          onToggle={() => toggleSection("details")}
        >
          <div className="sweater-editor__toggle-grid">
            <ToggleCard
              label="Резинка по низу"
              description="Добавляет рельефный пояс и визуально собирает изделие у низа."
              checked={state.details.hemRib}
              onChange={() => dispatch({ type: "toggle-detail", field: "hemRib" })}
            />
            <ToggleCard
              label="Манжеты"
              description="Подчёркивают рукав и усиливают реалистичность нижней кромки."
              checked={state.details.cuffs}
              onChange={() => dispatch({ type: "toggle-detail", field: "cuffs" })}
            />
            <ToggleCard
              label="Карманы"
              description="Накладные карманы на передней части изделия."
              checked={state.details.pockets}
              onChange={() => dispatch({ type: "toggle-detail", field: "pockets" })}
            />
            <ToggleCard
              label="Отделка горловины"
              description="Тонкая trim-линия по контуру выреза."
              checked={state.details.neckTrim}
              onChange={() => dispatch({ type: "toggle-detail", field: "neckTrim" })}
            />
            <ToggleCard
              label="Акцентная панель"
              description="Цветная вставка в верхней части спереди. Цвет и размер настраиваются ниже."
              checked={state.details.accentPanel}
              onChange={() => dispatch({ type: "toggle-detail", field: "accentPanel" })}
            />
          </div>
          {state.details.pockets ? (
            <>
              <NumericControl
                label="Ширина карманов"
                description="Реальная ширина каждого накладного кармана."
                value={state.details.pocketWidth}
                min={getRange(state, "details.pocketWidth").min}
                max={getRange(state, "details.pocketWidth").max}
                unit="см"
                onChange={(value) => dispatch({ type: "update-detail", field: "pocketWidth", value })}
              />
              <NumericControl
                label="Высота карманов"
                description="Реальная высота каждого накладного кармана."
                value={state.details.pocketHeight}
                min={getRange(state, "details.pocketHeight").min}
                max={getRange(state, "details.pocketHeight").max}
                unit="см"
                onChange={(value) => dispatch({ type: "update-detail", field: "pocketHeight", value })}
              />
              <div className="sweater-editor__color-grid sweater-editor__color-grid--single">
                <ColorField
                  label="Цвет карманов"
                  value={state.details.pocketColor}
                  onChange={(value) => dispatch({ type: "update-detail", field: "pocketColor", value })}
                />
              </div>
            </>
          ) : null}
          {state.details.accentPanel ? (
            <>
              <NumericControl
                label="Ширина вставки"
                description="Ширина акцентной панели на передней части."
                value={state.details.accentPanelWidth}
                min={getRange(state, "details.accentPanelWidth").min}
                max={getRange(state, "details.accentPanelWidth").max}
                unit="см"
                onChange={(value) => dispatch({ type: "update-detail", field: "accentPanelWidth", value })}
              />
              <NumericControl
                label="Высота вставки"
                description="Высота акцентной панели на передней части."
                value={state.details.accentPanelHeight}
                min={getRange(state, "details.accentPanelHeight").min}
                max={getRange(state, "details.accentPanelHeight").max}
                unit="см"
                onChange={(value) => dispatch({ type: "update-detail", field: "accentPanelHeight", value })}
              />
              <div className="sweater-editor__color-grid sweater-editor__color-grid--single">
                <ColorField
                  label="Цвет вставки"
                  value={state.details.accentPanelColor}
                  onChange={(value) => dispatch({ type: "update-detail", field: "accentPanelColor", value })}
                />
              </div>
            </>
          ) : null}
        </Section>

        <Section
          title="Пряжа"
          description="Реальный каталог пряжи влияет на SVG-фактуру, расчет материалов и стоимость."
          collapsible
          isOpen={openSections.yarn}
          onToggle={() => toggleSection("yarn")}
        >
          <div className="sweater-editor__yarn-grid">
            {YARN_PROFILES.map((profile) => (
              <button
                key={profile.id}
                type="button"
                className={`sweater-editor__yarn-card ${state.yarnProfileId === profile.id ? "is-active" : ""}`}
                onClick={() => dispatch({ type: "set-yarn-profile", yarnProfileId: profile.id })}
                aria-pressed={state.yarnProfileId === profile.id}
              >
                <strong>{profile.name}</strong>
                <span>{profile.composition}</span>
              </button>
            ))}
          </div>
          <div className="sweater-editor__metrics-grid">
            <div>
              <span>Плотность</span>
              <strong>
                {activeYarn.gaugeSts} п. / {activeYarn.gaugeRows} р.
              </strong>
            </div>
            <div>
              <span>Метраж и вес</span>
              <strong>
                {activeYarn.metersPerSkein} м / {activeYarn.skeinWeightG} г
              </strong>
            </div>
            <div>
              <span>Цена мотка</span>
              <strong>{formatMoney(activeYarn.pricePerSkein)}</strong>
            </div>
            <div>
              <span>Рекомендованные спицы</span>
              <strong>{activeYarn.recommendedNeedles.join(" / ")} мм</strong>
            </div>
          </div>
          <NumericControl
            label="Размер спиц"
            description="Используется в карте вязания и расчетной спецификации."
            value={state.production.needleSizeMm}
            min={getRange(state, "production.needleSizeMm").min}
            max={getRange(state, "production.needleSizeMm").max}
            unit="мм"
            step={0.5}
            onChange={(value) => dispatch({ type: "update-production", field: "needleSizeMm", value })}
          />
          <div className="sweater-editor__control">
            <div className="sweater-editor__control-copy">
              <span className="sweater-editor__control-label">Мастер</span>
              <span className="sweater-editor__control-description">
                Категория мастерства задает расчетную ставку без ручного ввода цены.
              </span>
            </div>
            <SegmentedButtons
              value={state.production.makerLevel}
              options={MAKER_LEVELS}
              ariaLabel="Категория мастера"
              columns={3}
              compact
              onChange={(value) => dispatch({ type: "update-production", field: "makerLevel", value })}
            />
          </div>
          <div className="sweater-editor__control">
            <div className="sweater-editor__control-copy">
              <span className="sweater-editor__control-label">Срок изготовления</span>
              <span className="sweater-editor__control-description">
                Срочность влияет на расчетную коммерческую надбавку.
              </span>
            </div>
            <SegmentedButtons
              value={state.production.timeline}
              options={PRODUCTION_TIMELINES}
              ariaLabel="Срок изготовления"
              columns={3}
              compact
              onChange={(value) => dispatch({ type: "update-production", field: "timeline", value })}
            />
          </div>
          <div className="sweater-editor__control">
            <div className="sweater-editor__control-copy">
              <span className="sweater-editor__control-label">Упаковка</span>
              <span className="sweater-editor__control-description">
                Вариант упаковки задает фиксированную добавку к расчету.
              </span>
            </div>
            <SegmentedButtons
              value={state.production.packaging}
              options={PACKAGING_OPTIONS}
              ariaLabel="Упаковка"
              columns={3}
              compact
              onChange={(value) => dispatch({ type: "update-production", field: "packaging", value })}
            />
          </div>
        </Section>

        <Section
          title="Фактура и цвет"
          description="Основные узоры задаются по зонам изделия, trims настраиваются отдельно."
          collapsible
          isOpen={openSections.pattern}
          onToggle={() => toggleSection("pattern")}
        >
          <PatternZoneEditor
            title="Корпус"
            description="Основной узор и палитра для переда и спинки."
            zone="body"
            state={state}
            dispatch={dispatch}
          />
          <PatternZoneEditor
            title="Рукава"
            description="Узор, цветовая схема и масштаб текстуры на рукавах."
            zone="sleeves"
            state={state}
            dispatch={dispatch}
          />
          <PatternZoneEditor
            title="Воротник"
            description="Отдельная зона для стойки, гольфа или основной горловины."
            zone="collar"
            state={state}
            dispatch={dispatch}
            disabled={!hasSeparateCollar}
            disabledReason="Для круглой горловины и V-выреза отдельного воротника нет: видимая внутренняя часть наследует узор и цвет корпуса. Отделка настраивается ниже."
          />
          <TrimPatternEditor
            title="Нижняя резинка"
            description="Отделка по низу корпуса."
            trim="hem"
            state={state}
            dispatch={dispatch}
          />
          <TrimPatternEditor
            title="Манжеты"
            description="Отдельный рисунок и цвет отделки рукавов."
            trim="cuffs"
            state={state}
            dispatch={dispatch}
          />
          <TrimPatternEditor
            title="Горловина"
            description="Обвязка выреза или края воротника."
            trim="neckline"
            state={state}
            dispatch={dispatch}
          />
        </Section>

        <Section
          title="Сводка изделия"
          description="Мерки и форма, расчет пряжи и карта вязания по деталям."
          collapsible
          isOpen={openSections.summary}
          onToggle={() => toggleSection("summary")}
        >
          <div className="sweater-editor__section-subtitle">Мерки и форма</div>
          <div className="sweater-editor__metrics-grid">
            <div>
              <span>Длина изделия</span>
              <strong>{state.derived.measurements.garmentLength} см</strong>
            </div>
            <div>
              <span>Полуобхват груди</span>
              <strong>{state.derived.measurements.bustHalf} см</strong>
            </div>
            <div>
              <span>Полуобхват низа</span>
              <strong>{state.derived.measurements.hemHalf} см</strong>
            </div>
            <div>
              <span>Ширина плеч</span>
              <strong>{state.derived.measurements.shoulderWidth} см</strong>
            </div>
            <div>
              <span>Длина рукава</span>
              <strong>{state.derived.measurements.sleeveLength} см</strong>
            </div>
            <div>
              <span>Горловина</span>
              <strong>
                {state.derived.measurements.necklineWidth} × {state.derived.measurements.necklineDepth} см
              </strong>
            </div>
            <div>
              <span>Нижняя резинка / манжета</span>
              <strong>
                {state.derived.measurements.hemRibHeight} см / {state.derived.measurements.cuffHeight} см
              </strong>
            </div>
            <div>
              <span>Спицы / пряжа</span>
              <strong>
                {state.derived.summary.needleLabel} / {state.derived.summary.yarnLabel}
              </strong>
            </div>
          </div>
          <div className="sweater-editor__section-subtitle">Пряжа и стоимость</div>
          <div className="sweater-editor__metrics-grid">
            <div>
              <span>Вес и метраж</span>
              <strong>
                {state.derived.calculationPreview.materialGrams} г / {state.derived.calculationPreview.materialMeters} м
              </strong>
            </div>
            <div>
              <span>Мотки и часы</span>
              <strong>
                {state.derived.calculationPreview.skeins} шт / {state.derived.calculationPreview.laborHours} ч
              </strong>
            </div>
            <div>
              <span>Пряжа / работа</span>
              <strong>
                {formatMoney(state.derived.calculationPreview.yarnCost)} / {formatMoney(state.derived.calculationPreview.workCost)}
              </strong>
            </div>
            <div>
              <span>Накладные / база</span>
              <strong>
                {formatMoney(state.derived.calculationPreview.overheadCost)} / {formatMoney(state.derived.calculationPreview.baseCost)}
              </strong>
            </div>
            <div>
              <span title="Запас пряжи на случай ошибок, распускания и докупки — рекомендуется 10–15%.">
                Резерв ℹ
              </span>
              <strong>{Math.round((state.derived.calculationPreview.reserveFactor - 1) * 100)}%</strong>
            </div>
            <div>
              <span>Итоговая цена</span>
              <strong>{formatMoney(state.derived.calculationPreview.estimatedPrice)}</strong>
            </div>
          </div>
          <div className="sweater-editor__section-subtitle">Карта вязания</div>
          <div className="sweater-editor__knitting-map">
            {state.derived.knittingMap.map((entry) => (
              <div key={entry.id} className="sweater-editor__knitting-card">
                <div className="sweater-editor__knitting-head">
                  <strong>{entry.label}</strong>
                  <span>{entry.patternLabel}</span>
                </div>
                <div className="sweater-editor__knitting-meta">
                  <span>
                    {entry.widthCm} × {entry.lengthCm} см
                  </span>
                  <span>
                    {entry.adjustedStitches} п. / {entry.rows} р.
                  </span>
                  <span>
                    {entry.yarnGrams} г / {entry.yarnMeters} м
                  </span>
                </div>
                <p className="sweater-editor__knitting-copy">{entry.shaping}</p>
                <p className="sweater-editor__knitting-copy">
                  Раппорт {entry.rapportMultiple}, raw {entry.rawStitches} п. {"->"} corrected {entry.adjustedStitches} п.
                </p>
              </div>
            ))}
          </div>
          {state.validation.notes.length > 0 ? (
            <div className="sweater-editor__notes">
              {state.validation.notes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          ) : null}
        </Section>
      </aside>

      <div className="sweater-editor__stage">
        <div className="sweater-editor__stage-topbar">
          <div className="sweater-editor__stage-panel sweater-editor__stage-panel--summary">
            <div className="sweater-editor__stage-copy">
              <span className="sweater-editor__stage-kicker">
                Активная зона: {PART_TITLES[state.activePart]}
              </span>
              <strong>{state.derived.summary.fitLabel}</strong>
              <div className="sweater-editor__stage-meta">
                <span>{constructionLabel}</span>
                <span>{collarLabel}</span>
                <span>{state.derived.summary.needleLabel}</span>
              </div>
            </div>
          </div>
          <div className="sweater-editor__stage-panel sweater-editor__stage-panel--parts">
            <span className="sweater-editor__stage-kicker">Навигация по модели</span>
            <div className="sweater-editor__stage-actions">
              {partOptions.map((part) => (
                <button
                  key={part.value}
                  type="button"
                  className={`sweater-editor__part-chip ${state.activePart === part.value ? "is-active" : ""}`}
                  onClick={() => selectPart(part.value)}
                  aria-pressed={state.activePart === part.value}
                >
                  <strong>{part.label}</strong>
                  <span>{PART_DESCRIPTIONS[part.value]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        {state.view === "front" ? (
          <SweaterCanvas state={state} onSelectPart={selectPart} />
        ) : (
          <SweaterWebGLCanvas
            activePart={state.activePart}
            collarStyle={state.collarStyle}
            className="sweater-editor__canvas-frame sweater-editor__canvas-frame--webgl"
            details={state.details}
            fallback={<SweaterCanvas state={state} onSelectPart={selectPart} />}
            model={webGLModel}
            onSelectPart={selectPart}
            pattern={state.pattern}
            yarn={activeYarn}
          />
        )}
      </div>
    </div>
  );
};
