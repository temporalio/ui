import type { Component } from 'svelte';

import type {
  ComputeProviderTemplates,
  ComputeProviderValue,
} from '../compute-providers';
import type { ComputeFieldErrors, ComputeFieldValues } from '../shared';

/**
 * The props of every provider field section. One shape for all, so the
 * registry holds any provider's sections in one slot.
 */
export interface ComputeSectionProps {
  values: ComputeFieldValues;
  errors: ComputeFieldErrors;
  /** Prefixes field ids so the fields can render more than once on a page. */
  fieldId: (name: string) => string;
  /**
   * A suggestion for the resource field, when the consumer can make one. The
   * high availability form offers a regional ARN here; a provider with nothing
   * to suggest ignores it.
   */
  resourcePlaceholder?: string;
  /**
   * The regions this provider may deploy to, when the consumer names a list.
   * A provider that offers no regional choice ignores it.
   */
  deployRegions?: string[];
  /** The selected provider, for a section shared by more than one. */
  provider: ComputeProviderValue;
  /** This provider's own templates, already picked out of the map. */
  templates?: ComputeProviderTemplates;
  terraformModuleHref?: string;
}

export type ComputeSection = Component<ComputeSectionProps>;
