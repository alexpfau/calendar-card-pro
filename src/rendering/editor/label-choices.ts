import type { HaFormSchema } from './ha-form';
import { select } from './schemas/common';
import {
  LABEL_ICON_SOURCE,
  LABEL_IMAGE_SOURCE,
  LABEL_PARTS,
  labelFamily,
  labelFamilyFor,
  labelIconSourceOf,
  labelImageSourceOf,
} from './schemas/entity';
import { deepEqual } from './value';
import { ENTITY_ICON_SENTINEL } from '../../utils/entity-icons';
import { getLabelType } from '../../utils/helpers';

/** A draft's editing control, not a stored label type. */
export type LabelMode = 'text' | 'icon' | 'home_assistant' | 'image' | 'person';
export type SplitLabelMode = LabelMode | typeof LABEL_PARTS;

/** The supported scalar control for an authored label, or no control for an unfamiliar shape. */
export function labelModeOf(label: unknown): LabelMode | undefined {
  if (typeof label !== 'string') return undefined;
  switch (getLabelType(label)) {
    case 'icon':
      return labelIconSourceOf(label) === 'home_assistant'
        ? 'home_assistant'
        : label.startsWith('mdi:')
          ? 'icon'
          : undefined;
    case 'image':
      return labelImageSourceOf(label) === 'person' ? 'person' : 'image';
    case 'text':
      return 'text';
    default:
      return undefined;
  }
}

/** The starting control for each split part, with raw text and ordered parts as escape hatches. */
export function splitLabelMode(label: unknown): SplitLabelMode {
  return Array.isArray(label) ? LABEL_PARTS : (labelModeOf(label) ?? 'text');
}

function typeOf(mode: SplitLabelMode): 'text' | 'icon' | 'image' | typeof LABEL_PARTS {
  if (mode === 'home_assistant') return 'icon';
  if (mode === 'person') return 'image';
  return mode;
}

/** The calendar's label controls without the options these drafts do not store. */
export function labelChoiceFields(
  language: string,
  mode: SplitLabelMode,
  parts: boolean,
): HaFormSchema[] {
  const type = typeOf(mode);
  return [
    {
      ...select(
        language,
        'label_mode',
        parts ? ['text', 'icon', 'image', LABEL_PARTS] : ['icon', 'text', 'image'],
        'entity.label_type',
      ),
      required: true,
    },
    ...labelFamilyFor(
      labelFamily(language),
      type,
      mode === 'home_assistant' ? 'home_assistant' : 'custom',
      mode === 'person' ? 'person' : 'custom',
    )
      .filter(
        (field) =>
          field.name === 'label' ||
          field.name === LABEL_ICON_SOURCE ||
          field.name === LABEL_IMAGE_SOURCE,
      )
      .map((field) => (field.name === 'label' ? field : { ...field, required: true })),
  ];
}

/** Data shown by the selected control; projecting a value here never changes the draft itself. */
export function labelChoiceData(mode: SplitLabelMode, label: unknown): Record<string, unknown> {
  const type = typeOf(mode);
  return {
    label_mode: type,
    ...(type === 'icon' && {
      [LABEL_ICON_SOURCE]: mode === 'home_assistant' ? 'home_assistant' : 'custom',
    }),
    ...(type === 'image' && { [LABEL_IMAGE_SOURCE]: mode === 'person' ? 'person' : 'custom' }),
    ...(mode !== 'home_assistant' && {
      label:
        mode === LABEL_PARTS
          ? Array.isArray(label)
            ? label.filter((part): part is string => typeof part === 'string')
            : typeof label === 'string' && label !== ''
              ? [label]
              : []
          : typeof label === 'string' &&
              (mode === 'text' || mode === 'image' || labelModeOf(label) === mode)
            ? label
            : '',
    }),
  };
}

/** Interpret a whole form echo as a control choice or an edit, never both implicitly. */
export function labelChoiceChange(
  shown: Readonly<Record<string, unknown>>,
  incoming: Readonly<Record<string, unknown>>,
  parts: boolean,
): { mode?: SplitLabelMode; write?: { label: string | string[] } } {
  if (incoming.label_mode !== shown.label_mode) {
    const type = incoming.label_mode;
    if (type === 'text' || type === 'icon' || type === 'image' || (parts && type === LABEL_PARTS)) {
      return { mode: type };
    }
  }
  if (shown.label_mode === 'icon' && incoming[LABEL_ICON_SOURCE] !== shown[LABEL_ICON_SOURCE]) {
    if (incoming[LABEL_ICON_SOURCE] === 'home_assistant') {
      return { mode: 'home_assistant', write: { label: ENTITY_ICON_SENTINEL } };
    }
    if (incoming[LABEL_ICON_SOURCE] === 'custom') return { mode: 'icon' };
  }
  if (shown.label_mode === 'image' && incoming[LABEL_IMAGE_SOURCE] !== shown[LABEL_IMAGE_SOURCE]) {
    if (incoming[LABEL_IMAGE_SOURCE] === 'person') return { mode: 'person' };
    if (incoming[LABEL_IMAGE_SOURCE] === 'custom') return { mode: 'image' };
  }
  if (!('label' in shown) || deepEqual(shown.label, incoming.label)) return {};
  const value = incoming.label;
  if (typeof value === 'string') return { write: { label: value } };
  if (parts && shown.label_mode === LABEL_PARTS && Array.isArray(value)) {
    return { write: { label: value.filter((part): part is string => typeof part === 'string') } };
  }
  if (value === undefined || value === null) {
    return { write: { label: shown.label_mode === LABEL_PARTS ? [] : '' } };
  }
  return {};
}
