import { asEntityConfig, fromEntityFormData, toEntityFormData } from './entities';
import type { HaFormSchema } from './ha-form';
import { select } from './schemas/common';
import {
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SOURCE,
  LABEL_TYPE,
  labelFamily,
  labelFamilyFor,
  labelIconSourceOf,
  labelImageSourceOf,
} from './schemas/entity';
import { deepEqual } from './value';
import type { EntityConfig, Hass } from '../../config/types';
import { ENTITY_ICON_SENTINEL } from '../../utils/entity-icons';
import { getLabelType } from '../../utils/helpers';

/** A draft's editing control, not a stored label type. */
export type LabelMode = 'text' | 'icon' | 'home_assistant' | 'image' | 'person';
export interface LabelDraft {
  readonly mode: LabelMode;
  /** A mode choice can show a starting value without replacing the authored rule label. */
  readonly seed?: string;
}

/** The supported scalar control for an authored label, or no control for an unfamiliar shape. */
export function labelModeOf(label: unknown): LabelMode | undefined {
  if (typeof label !== 'string') return undefined;
  switch (getLabelType(label)) {
    case 'icon':
      return labelIconSourceOf(label) === 'home_assistant' ? 'home_assistant' : 'icon';
    case 'image':
      return labelImageSourceOf(label) === 'person' ? 'person' : 'image';
    case 'text':
      return 'text';
    default:
      return undefined;
  }
}

function typeOf(mode: LabelMode): 'text' | 'icon' | 'image' {
  if (mode === 'home_assistant') return 'icon';
  if (mode === 'person') return 'image';
  return mode;
}

/** The calendar's label controls without the options these drafts do not store. */
export function labelChoiceFields(language: string, mode: LabelMode): HaFormSchema[] {
  const type = typeOf(mode);
  return [
    select(language, 'label_mode', ['text', 'icon', 'image'], 'entity.label_type'),
    ...labelFamilyFor(
      labelFamily(language),
      type,
      mode === 'home_assistant' ? 'home_assistant' : 'custom',
      mode === 'person' ? 'person' : 'custom',
    ).filter(
      (field) =>
        field.name === 'label' ||
        field.name === LABEL_ICON_SOURCE ||
        field.name === LABEL_IMAGE_SOURCE,
    ),
  ];
}

/** Start where the calendar's control starts, without writing the rule until a value is picked. */
export function labelChoiceStart(mode: LabelMode, entry: EntityConfig, hass?: Hass): LabelDraft {
  const data = toEntityFormData(entry);
  const written = asEntityConfig(
    fromEntityFormData(
      entry.entity,
      {
        ...data,
        [LABEL_TYPE]: typeOf(mode),
        [LABEL_ICON_SOURCE]: mode === 'home_assistant' ? 'home_assistant' : 'custom',
        [LABEL_IMAGE_SOURCE]: mode === 'person' ? 'person' : 'custom',
      },
      entry,
      undefined,
      hass,
    ),
  );
  // Unlike a calendar, entering the person picker does not choose somebody on the user's behalf.
  const seed = mode === 'person' ? entry.label : written.label;
  return {
    mode,
    seed:
      typeof seed === 'string' && (mode !== 'person' || labelModeOf(seed) === 'person') ? seed : '',
  };
}

/** Data shown by the selected control; projecting a value here never changes the draft itself. */
export function labelChoiceData(draft: LabelDraft, label: unknown): Record<string, unknown> {
  const { mode, seed } = draft;
  const type = typeOf(mode);
  return {
    label_mode: type,
    ...(type === 'icon' && {
      [LABEL_ICON_SOURCE]: mode === 'home_assistant' ? 'home_assistant' : 'custom',
    }),
    ...(type === 'image' && { [LABEL_IMAGE_SOURCE]: mode === 'person' ? 'person' : 'custom' }),
    ...(mode !== 'home_assistant' && {
      label:
        seed ??
        (typeof label === 'string' &&
        (mode === 'text' ||
          (mode === 'image' && labelImageSourceOf(label) !== 'person') ||
          labelModeOf(label) === mode)
          ? label
          : ''),
    }),
  };
}

/** Interpret a whole form echo as a control choice or an edit, never both implicitly. */
export function labelChoiceChange(
  shown: Readonly<Record<string, unknown>>,
  incoming: Readonly<Record<string, unknown>>,
): { mode?: LabelMode; label?: string } {
  if (incoming.label_mode !== shown.label_mode) {
    const type = incoming.label_mode;
    if (type === 'text' || type === 'icon' || type === 'image') {
      return { mode: type };
    }
  }
  if (shown.label_mode === 'icon' && incoming[LABEL_ICON_SOURCE] !== shown[LABEL_ICON_SOURCE]) {
    if (incoming[LABEL_ICON_SOURCE] === 'home_assistant') {
      return { mode: 'home_assistant', label: ENTITY_ICON_SENTINEL };
    }
    if (incoming[LABEL_ICON_SOURCE] === 'custom') return { mode: 'icon' };
  }
  if (shown.label_mode === 'image' && incoming[LABEL_IMAGE_SOURCE] !== shown[LABEL_IMAGE_SOURCE]) {
    if (incoming[LABEL_IMAGE_SOURCE] === 'person') return { mode: 'person' };
    if (incoming[LABEL_IMAGE_SOURCE] === 'custom') return { mode: 'image' };
  }
  if (!('label' in shown) || deepEqual(shown.label, incoming.label)) return {};
  const value = incoming.label;
  if (typeof value === 'string') return { label: value };
  if (value === undefined || value === null) return { label: '' };
  return {};
}
