import { serializeAnnotatedType } from "@atscript/typescript/utils";
import {
  getUiTexts,
  type ClientFactory,
  type CreateFormDefOptions,
  type FormDef,
} from "@atscript/ui";
import { vi } from "vitest";
import type { FieldScope } from "../form/context";
import { createAsFormDef } from "../form/create-as-form-def";
import { createForm, type FormOptions } from "../form/create-form";
import { computed } from "../reactivity";
import { TripCity, TripForm } from "./fixtures/trip-form.as";

export const texts = getUiTexts();
export const root: FieldScope = { path: computed(() => "") };

export const CITIES = [
  { code: "BER", name: "Berlin", country: "DE" },
  { code: "BON", name: "Bonn", country: "DE" },
  { code: "LYO", name: "Lyon", country: "FR" },
];

/** A client of the cities' dictionary; `query` answers every row unless told otherwise. */
export function cityClient(query = vi.fn(async (_q: unknown): Promise<unknown[]> => CITIES)) {
  const meta = vi.fn(async () => ({
    searchable: false,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["code"],
    preferredId: ["code"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    relations: [],
    fields: { code: {}, name: {}, country: {} },
    type: serializeAnnotatedType(TripCity),
  }));
  const clientFactory = (() => ({
    meta,
    query,
    invalidateMeta: vi.fn(),
  })) as unknown as ClientFactory;
  return { meta, query, clientFactory };
}

export interface Trip {
  country?: string;
  city?: string;
  cityName?: string;
  title: string;
  traveller: string;
}

/** A form of a trip, not started. */
export function tripForm(
  value: Partial<Trip> = {},
  options: Partial<FormOptions<{ value: Trip }>> = {},
  defOptions?: CreateFormDefOptions,
) {
  const { def, formData } = createAsFormDef(TripForm, undefined, defOptions);
  const data = formData as unknown as { value: Trip };
  data.value = { title: "", traveller: "", ...value };
  const form = createForm<{ value: Trip }>(
    { def: () => def, formData: () => data, ...options },
    { texts },
  );
  return { def, data, form };
}

export const fieldOf = (def: FormDef, path: string) => def.fields.find((f) => f.path === path)!;
