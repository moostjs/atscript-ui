import type { ClientFactory } from "@atscript/ui";
import {
  createValueHelp,
  type UseAsValueHelpOptions as ValueHelpOptions,
  type UseAsValueHelpReturn,
  type ValueHelpEnvironment,
} from "@atscript/ui-core/form";
import {
  getCurrentInstance,
  getCurrentScope,
  inject,
  onScopeDispose,
  type InjectionKey,
} from "vue";
import { useScopeAt, type PositionOption } from "./field-position";
import { useAsTexts } from "./use-as-locale";
import { useFormHandle } from "./use-form-context";

export type { UseAsValueHelpReturn } from "@atscript/ui-core/form";

/**
 * With `position` of `useAsField(field)` the picker also knows whether the field itself is hidden:
 * `useAsValueHelp({ info, model, onBlur, position })`.
 */
export interface UseAsValueHelpOptions extends ValueHelpOptions, PositionOption {}

/** Vue inject key used by `AsForm` to publish a per-form `ClientFactory` override. */
export const CLIENT_FACTORY_KEY: InjectionKey<ClientFactory> = Symbol("as-client-factory");

/** What the pickers around the caller read their dictionaries with. */
export function useValueHelpEnvironment(): ValueHelpEnvironment {
  return { texts: useAsTexts(), clientFactory: inject(CLIENT_FACTORY_KEY, null) ?? undefined };
}

/**
 * The value help of the field around the caller (`createValueHelp`), for the component's lifetime.
 * Outside a component nothing is asked before `kickoff()`; outside an effect scope nothing stops it,
 * so it does not hold the dictionary in the cache.
 */
export function useAsValueHelp(options: UseAsValueHelpOptions): UseAsValueHelpReturn {
  const help = createValueHelp(
    useFormHandle(),
    useScopeAt(options.position),
    options,
    useValueHelpEnvironment(),
  );
  const scoped = !!getCurrentScope();
  const stop = help.start({ ask: !!getCurrentInstance(), hold: scoped });
  if (scoped) onScopeDispose(stop);
  return help;
}
