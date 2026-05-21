import { useEffect, useMemo, useReducer, useState } from "react";
import { buildGarmentShell3D } from "../geometry/buildGarmentShell3D";
import { GarmentWebGLCanvas } from "../render/GarmentWebGLCanvas";
import {
  COLLAR_STYLES,
  COLOR_MODES,
  CONSTRUCTIONS,
  MODES,
  PART_TITLES,
  SILHOUETTES,
  SIZE_BASES,
  STITCHES,
  SWEATER_VIEWS,
  YARN_PROFILES,
} from "../model/constants";
import { sweaterEditorInitialState, sweaterEditorReducer } from "../model/reducer";
import type { SweaterEditorState, SweaterPart } from "../model/types";

// Legacy UI-shell. Сохранён для сравнения старой WebGL-интеграции; публичный
// экспорт фичи сейчас указывает на SweaterEditorModern.tsx.

const Section: React.FC<{
  title: string;
  description?: string;
  children: React.ReactNode;
  collapsible?: boolean;
  isOpen?: boolean;
  isActive?: boolean;
  onToggle?: () => void;
}> = ({ title, description, children, collapsible = false, isOpen = true, isActive = false, onToggle }) => (
  <section className={`sweater-editor__section ${collapsible ? "is-collapsible" : ""} ${isOpen ? "is-open" : ""} ${isActive ? "is-active" : ""}`}>
    {collapsible ? (
      <button type="button" className="sweater-editor__section-toggle" onClick={onToggle}>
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

const SegmentedButtons = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) => (
  <div className="sweater-editor__segmented">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        className={option.value === value ? "is-active" : ""}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
);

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

  const isNumericDraft = (rawValue: string) => /^-?\d*([.,]\d*)?$/.test(rawValue);
  const commitDraft = () => {
    const normalizedValue = draftValue.replace(",", ".").trim();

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

  return (
    <label className="sweater-editor__control">
      <div className="sweater-editor__control-top">
        <div>
          <span className="sweater-editor__control-label">{label}</span>
          <span className="sweater-editor__control-description">{description}</span>
        </div>
        <div className="sweater-editor__value-wrap">
          <input
            type="text"
            inputMode="decimal"
            value={draftValue}
            onChange={(event) => {
              if (isNumericDraft(event.target.value)) {
                setDraftValue(event.target.value);
              }
            }}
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
          <span>{unit}</span>
        </div>
      </div>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
};

const ToggleCard: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}> = ({ label, description, checked, onChange }) => (
  <button type="button" className={`sweater-editor__toggle-card ${checked ? "is-active" : ""}`} onClick={onChange}>
    <span>{label}</span>
    <small>{description}</small>
  </button>
);

const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ label, value, onChange }) => (
  <label className="sweater-editor__color-field">
    <span>{label}</span>
    <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
  </label>
);

const getRange = (state: SweaterEditorState, key: keyof SweaterEditorState["validation"]["ranges"]) =>
  state.validation.ranges[key];

const sizeOptions = Object.keys(SIZE_BASES).map((size) => ({
  value: size as keyof typeof SIZE_BASES,
  label: size,
}));

const partOptions = (Object.keys(PART_TITLES) as SweaterPart[]).map((part) => ({
  value: part,
  label: PART_TITLES[part],
}));

export const SweaterEditor: React.FC = () => {
  const [state, dispatch] = useReducer(sweaterEditorReducer, sweaterEditorInitialState);
  const [inspectorPart, setInspectorPart] = useState<SweaterPart | null>(null);

  const selectPart = (part: SweaterPart) => {
    dispatch({ type: "set-active-part", part });
    setInspectorPart((current) => (current === part ? null : part));
  };

  const model = useMemo(() => buildGarmentShell3D(state), [state]);
  const activeYarn =
    YARN_PROFILES.find((p) => p.id === state.yarnProfileId) ?? YARN_PROFILES[0];

  return (
    <div className={`sweater-editor ${inspectorPart ? `sweater-editor--open-${inspectorPart}` : "sweater-editor--compact"}`}>
      <aside className="sweater-editor__inspector">
        <div className="sweater-editor__hero">
          <p className="sweater-editor__eyebrow">Конфигуратор изделия</p>
          <h1>Реалистичный редактор свитера</h1>
          <p className="sweater-editor__lead">
            Модель строится по меркам и посадке, а SVG автоматически перестраивает рукава, горловину и декоративные зоны.
          </p>
          <div className="sweater-editor__summary-card">
            <strong>{state.derived.summary.title}</strong>
            <span>{state.derived.summary.necklineLabel}</span>
            <span>{state.derived.summary.paletteLabel}</span>
          </div>
        </div>

        <Section title="Базовая модель" description="Можно быстро взять базовую заготовку или начать с нейтрального шаблона.">
          <div className="sweater-editor__mode-grid">
            {MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                className={`sweater-editor__mode-card ${state.mode === mode.value ? "is-active" : ""}`}
                onClick={() => dispatch({ type: "set-mode", mode: mode.value })}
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

        <Section title="Ракурс" description="Три стабильных вида вместо свободного вращения, чтобы не ломать пропорции.">
          <SegmentedButtons
            value={state.view}
            options={SWEATER_VIEWS}
            onChange={(view) => dispatch({ type: "set-view", view })}
          />
        </Section>

        <Section title="Размер" description="Женская сетка XS-XXL задаёт основу, а дальше мерки можно скорректировать вручную.">
          <SegmentedButtons
            value={state.sizePreset}
            options={sizeOptions}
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

        <Section title="Посадка" description="Силуэт и конструкция влияют на геометрию и точки крепления частей изделия.">
          <SegmentedButtons
            value={state.silhouette}
            options={SILHOUETTES}
            onChange={(silhouette) => dispatch({ type: "set-silhouette", silhouette })}
          />
          <SegmentedButtons
            value={state.construction}
            options={CONSTRUCTIONS}
            onChange={(construction) => dispatch({ type: "set-construction", construction })}
          />
        </Section>

        <Section title="Часть изделия" description="На холсте и в панели можно быстро переключаться между зонами модели.">
          <SegmentedButtons
            value={state.activePart}
            options={partOptions}
            onChange={selectPart}
          />
        </Section>

        <Section title="Тело" description="Основные мерки корпуса изделия, которые влияют на силуэт и посадку рукавов.">
          <NumericControl
            label="Длина изделия"
            description="От плеча до низа."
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
            description="Контролирует линию плеч и ограничения горловины."
            value={state.body.shoulderWidth}
            min={getRange(state, "body.shoulderWidth").min}
            max={getRange(state, "body.shoulderWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "shoulderWidth", value })}
          />
          <NumericControl
            label="Глубина проймы"
            description="Определяет место крепления рукавов."
            value={state.body.armholeDepth}
            min={getRange(state, "body.armholeDepth").min}
            max={getRange(state, "body.armholeDepth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-body", field: "armholeDepth", value })}
          />
        </Section>

        <Section title="Рукава" description="Числовые мерки задают форму рукава и зону его крепления к телу.">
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
            description="Финальная ширина у кисти."
            value={state.sleeves.cuffWidth}
            min={getRange(state, "sleeves.cuffWidth").min}
            max={getRange(state, "sleeves.cuffWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "cuffWidth", value })}
          />
          <NumericControl
            label="Высота манжеты"
            description="Зона резинки на рукаве."
            value={state.sleeves.cuffHeight}
            min={getRange(state, "sleeves.cuffHeight").min}
            max={getRange(state, "sleeves.cuffHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-sleeves", field: "cuffHeight", value })}
          />
        </Section>

        <Section title="Воротник" description="Ширина, глубина и высота влияют на вырез и общий характер модели.">
          <SegmentedButtons
            value={state.collarStyle}
            options={COLLAR_STYLES}
            onChange={(collarStyle) => dispatch({ type: "set-collar-style", collarStyle })}
          />
          <NumericControl
            label="Ширина горловины"
            description="Ограничивается шириной плеч."
            value={state.collar.necklineWidth}
            min={getRange(state, "collar.necklineWidth").min}
            max={getRange(state, "collar.necklineWidth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "necklineWidth", value })}
          />
          <NumericControl
            label="Глубина горловины"
            description="Насколько низко уходит вырез."
            value={state.collar.necklineDepth}
            min={getRange(state, "collar.necklineDepth").min}
            max={getRange(state, "collar.necklineDepth").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "necklineDepth", value })}
          />
          <NumericControl
            label="Высота воротника"
            description="Объём стойки или гольфа."
            value={state.collar.collarHeight}
            min={getRange(state, "collar.collarHeight").min}
            max={getRange(state, "collar.collarHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "collarHeight", value })}
          />
          <NumericControl
            label="Высота резинки"
            description="Толщина отделки у основания воротника."
            value={state.collar.ribHeight}
            min={getRange(state, "collar.ribHeight").min}
            max={getRange(state, "collar.ribHeight").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "ribHeight", value })}
          />
          <NumericControl
            label="Посадка воротника"
            description="Сдвиг ширины воротника относительно базовой горловины."
            value={state.collar.collarFit}
            min={getRange(state, "collar.collarFit").min}
            max={getRange(state, "collar.collarFit").max}
            unit="см"
            onChange={(value) => dispatch({ type: "update-collar", field: "collarFit", value })}
          />
        </Section>

        <Section title="Детали" description="Дополнительные модули включаются отдельно и не ломают основную геометрию.">
          <div className="sweater-editor__toggle-grid">
            <ToggleCard
              label="Резинка по низу"
              description="Добавляет рельефный нижний пояс."
              checked={state.details.hemRib}
              onChange={() => dispatch({ type: "toggle-detail", field: "hemRib" })}
            />
            <ToggleCard
              label="Манжеты"
              description="Подчёркивают рукав и усиливают реализм."
              checked={state.details.cuffs}
              onChange={() => dispatch({ type: "toggle-detail", field: "cuffs" })}
            />
            <ToggleCard
              label="Карманы"
              description="Накладные карманы на передней части."
              checked={state.details.pockets}
              onChange={() => dispatch({ type: "toggle-detail", field: "pockets" })}
            />
            <ToggleCard
              label="Отделка горловины"
              description="Тонкая линия trim по вырезу."
              checked={state.details.neckTrim}
              onChange={() => dispatch({ type: "toggle-detail", field: "neckTrim" })}
            />
            <ToggleCard
              label="Акцентная панель"
              description="Простая зональная вставка на переде."
              checked={state.details.accentPanel}
              onChange={() => dispatch({ type: "toggle-detail", field: "accentPanel" })}
            />
          </div>
        </Section>

        <Section title="Пряжа" description="Профиль пряжи влияет на масштаб петли, пушистость, плотность и стоимость.">
          <div className="sweater-editor__yarn-grid">
            {YARN_PROFILES.map((profile) => (
              <button
                key={profile.id}
                type="button"
                className={`sweater-editor__yarn-card ${state.yarnProfileId === profile.id ? "is-active" : ""}`}
                onClick={() => dispatch({ type: "set-yarn-profile", yarnProfileId: profile.id })}
              >
                <strong>{profile.name}</strong>
                <span>{profile.description}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Фактура и цвет" description="В MVP поддерживаются базовые фактуры и простые цветовые схемы.">
          <SegmentedButtons
            value={state.pattern.stitch}
            options={STITCHES}
            onChange={(stitch) => dispatch({ type: "update-pattern", field: "stitch", value: stitch })}
          />
          <SegmentedButtons
            value={state.pattern.colorMode}
            options={COLOR_MODES}
            onChange={(colorMode) => dispatch({ type: "update-pattern", field: "colorMode", value: colorMode })}
          />
          {state.pattern.colorMode === "stripes" && (
            <NumericControl
              label="Количество полос"
              description="Работает только в режиме полос."
              value={state.pattern.stripeCount}
              min={2}
              max={8}
              unit=""
              onChange={(value) => dispatch({ type: "update-pattern", field: "stripeCount", value })}
            />
          )}
          <div className="sweater-editor__color-grid">
            <ColorField
              label="Основной цвет"
              value={state.pattern.primaryColor}
              onChange={(value) => dispatch({ type: "update-pattern", field: "primaryColor", value })}
            />
            <ColorField
              label="Второй цвет"
              value={state.pattern.secondaryColor}
              onChange={(value) => dispatch({ type: "update-pattern", field: "secondaryColor", value })}
            />
            <ColorField
              label="Акцент"
              value={state.pattern.accentColor}
              onChange={(value) => dispatch({ type: "update-pattern", field: "accentColor", value })}
            />
          </div>
        </Section>

        <Section title="Сводка мерок" description="Это итоговые величины, которые будут использоваться для внутренней спецификации.">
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
          <div>
            <strong>{state.derived.summary.fitLabel}</strong>
            <span>
              {state.construction} · {state.collarStyle}
            </span>
          </div>
          <div className="sweater-editor__stage-actions">
            {partOptions.map((part) => (
              <button
                key={part.value}
                type="button"
                className={state.activePart === part.value ? "is-active" : ""}
                onClick={() => selectPart(part.value)}
              >
                {part.label}
              </button>
            ))}
          </div>
        </div>
        <GarmentWebGLCanvas
          model={model}
          primaryColor={state.pattern.primaryColor}
          yarn={activeYarn}
          onSelectPart={selectPart}
        />
      </div>
    </div>
  );
};
