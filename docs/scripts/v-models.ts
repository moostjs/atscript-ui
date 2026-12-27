// Checked by `check-examples.mjs` with the examples: with `strictTemplates` a `v-model` is an error
// when its event may tell a value that the ref of the app does not take.
import type * as aooth from "@atscript/vue-aooth";
import type * as form from "@atscript/vue-form";
import type * as table from "@atscript/vue-table";
import type { TableGrouping } from "@atscript/vue-table";
import type * as wf from "@atscript/vue-wf";

type Components = typeof aooth & typeof form & typeof table & typeof wf;
type PropsOf<T> = T extends new (...args: never[]) => { $props: infer P } ? P : object;
type EventsOf<P> = keyof P & `onUpdate:${string}`;
/** The value of an event. */
type Told<P, K extends keyof P> =
  NonNullable<P[K]> extends (value: infer V, ...rest: never[]) => unknown ? V : never;
/** `"AsKpis onUpdate:total"` for each. */
type Named<M extends Record<keyof Components, string>> = {
  [Name in keyof Components]: M[Name] extends infer K extends string ? `${Name} ${K}` : never;
}[keyof Components];
type AllModels = Named<{ [Name in keyof Components]: EventsOf<PropsOf<Components[Name]>> }>;
type Undefined<P> = {
  [K in EventsOf<P>]-?: undefined extends Told<P, K> ? K : never;
}[EventsOf<P>];
type TellUndefined = Named<{ [Name in keyof Components]: Undefined<PropsOf<Components[Name]>> }>;

/** No event of a `v-model` tells `undefined`. A name here is one that may. */
export const undefinedTold: Record<TellUndefined, never> = {
  // The user wants the settings of the page again.
  "AsExportButton onUpdate:choice": undefined as never,
};

/** The line above has looked at the events there are. */
export const seen: AllModels[] = [
  "AsFilters onUpdate:overflowOpen",
  "AsKpis onUpdate:total",
  "AsTableRoot onUpdate:sorters",
  "AsTableRoot onUpdate:urlQuery",
];

/** `v-model:grouping` takes the short form, and tells the whole one. */
type Root = PropsOf<Components["AsTableRoot"]>;
export const wholeGrouping = (told: Told<Root, "onUpdate:grouping">): TableGrouping => told;
