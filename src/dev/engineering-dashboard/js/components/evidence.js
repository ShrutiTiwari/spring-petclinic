// Evidence state tag. Deliberately neutral in colour: it never signals health.

import { el } from '../core/ui.js';

export function evidenceTag(state, context) {
  const definition = context.config.policy.evidenceStates.states[state];
  return el('span', { class: `evidence-state e-${state}`, title: definition?.meaning }, definition?.label || state);
}
