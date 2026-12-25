import { useRef, type ReactNode } from "react";
import { fieldOf, type ClientFactory, type FormFieldDef, type ValueHelpInfo } from "@atscript/ui";
import * as form from "../index";
import {
  AsField,
  AsFieldScope,
  AsForm,
  AsFormRoot,
  AsLocaleProvider,
  createAsFormDef,
  type AsFormHandle,
  type UseAsFormOptions,
} from "../index";
import { ListsForm, ProfileForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { sweep, type Counter } from "./render-counts";

const PROFILE = createAsFormDef(ProfileForm).def;
const LISTS = createAsFormDef(ListsForm).def;
const data = () => ({ name: "Ada", seats: 2, address: { city: "Bonn" }, plan: "free" });
const lists = () => ({ words: ["a", "b"], entries: ["a", 1], place: [1, 2], reference: "a" });

const clientFactory = (() => ({
  meta: () => Promise.reject(new Error("There is no server.")),
})) as unknown as ClientFactory;

/** Everything a form takes as an object or a function, new at each call. */
const inline = (): Partial<UseAsFormOptions> => ({
  formContext: { user: { name: "Ada" }, roles: ["admin"] },
  errors: { name: "Taken", __form: "Not saved" },
  trackChanges: true,
  clientFactory,
  onSubmit: () => {},
  onError: () => {},
  onAction: () => {},
  onChange: () => {},
});

/** The hook is called in the component that makes the form, which `<AsForm>` renders. */
const beside =
  (use: (handle: AsFormHandle) => unknown, options = inline) =>
  (counter: Counter) =>
    function Page(): ReactNode {
      counter.one();
      const { def, formData } = form.useAsFormDef(ProfileForm, {
        data: data() as never,
        mode: "edit",
        context: { a: 1 },
        metaFields: { seats: {} },
      });
      const handle = form.useAsForm({ ...options(), def, formData }) as AsFormHandle;
      use(handle);
      return (
        <AsForm
          form={handle}
          types={{ ...types }}
          components={{ stars: () => null }}
          renderHeader={(state) => <h1>{state.title}</h1>}
          renderAfter={(state) => <p>{state.changes.length}</p>}
        />
      );
    };

/** The hook is called inside a form, by a component that renders with the page. */
const inside = (use: () => unknown) => (counter: Counter) => {
  function Inside() {
    counter.one();
    use();
    return null;
  }
  return function Page(): ReactNode {
    const { def, formData } = form.useAsFormDef(ProfileForm, { data: data() as never });
    return (
      <AsFormRoot form={form.useAsForm({ ...inline(), def, formData })} types={{ ...types }}>
        <Inside />
        <AsField field={def.rootField} />
      </AsFormRoot>
    );
  };
};

const inLists = (use: () => unknown) => (counter: Counter) => {
  function Inside() {
    counter.one();
    use();
    return null;
  }
  return function Page(): ReactNode {
    const { def, formData } = form.useAsFormDef(ListsForm, { data: lists() as never });
    return (
      <AsFormRoot form={form.useAsForm({ ...inline(), def, formData })} types={{ ...types }}>
        <Inside />
      </AsFormRoot>
    );
  };
};

/** The same field, spread into another object. */
const again = (field: FormFieldDef): FormFieldDef => ({ ...field });
const name = () => again(fieldOf(PROFILE, "name"));
const DICTIONARY = { url: "/db/cities", targetField: "code" } as unknown as ValueHelpInfo;
const control = <V,>(value: V) => ({ value, onChange: () => {}, onBlur: () => {} });

sweep(
  form,
  {
    useAsForm: beside(() => {}),
    useAsFormDef: beside(() => {}),
    useAsFormState: beside((f) => form.useAsFormState(undefined, f)),
    "useAsFormState: a new object": beside((f) =>
      form.useAsFormState((s) => ({ dirty: s.isDirty, text: s.submitText }), f),
    ),
    "useAsFormState: objects in an object": beside((f) =>
      form.useAsFormState(
        (s) => ({ data: s.data, errors: { ...s.errors }, changed: s.changes.map((c) => c.path) }),
        f,
      ),
    ),
    "useAsFormState: a new array": beside((f) =>
      form.useAsFormState((s) => s.hiddenErrors.map((e) => ({ ...e })), f),
    ),
    "useAsFormState: the context": beside((f) => form.useAsFormState((s) => s.formContext, f)),
    "useAsFormState: inside": inside(() => form.useAsFormState((s) => ({ ...s }))),
    useAsFormContext: inside(() => form.useAsFormContext()),
    useAsField: inside(() => form.useAsField(name(), { error: "No", onRemove: () => {} })),
    "useAsField: an object": inside(() =>
      form.useAsField(again(fieldOf(PROFILE, "address")), { followValue: true }),
    ),
    useAsFieldShell: inside(() => {
      const props = form.useAsField(name());
      return form.useAsFieldShell({ ...props });
    }),
    useAsCustomField: inside(() =>
      form.useAsCustomField({
        path: "mine",
        value: { a: 1 },
        onChange: () => {},
        rules: [() => "No"],
      }),
    ),
    useAsArray: inLists(() => {
      const words = again(fieldOf(LISTS, "words"));
      const { position } = form.useAsField(words);
      form.useAsArray(words, { position, itemName: "word" });
    }),
    useAsTuple: inLists(() => {
      const place = again(fieldOf(LISTS, "place"));
      const { position } = form.useAsField(place);
      form.useAsTuple(place, { position });
    }),
    useAsUnion: inLists(() => {
      const reference = again(fieldOf(LISTS, "reference"));
      const { position } = form.useAsField(reference);
      form.useAsUnion(reference, { position });
    }),
    useAsVisibleFields: inside(() => form.useAsVisibleFields(PROFILE.fields.map(again))),
    useAsOptionalField: inside(() => form.useAsOptionalField(again(fieldOf(PROFILE, "about")))),
    useAsTypeMap: inside(() => form.useAsTypeMap()),
    useAsDescendantErrorCounts: inside(() => form.useAsDescendantErrorCounts()),
    useAsErrorDismiss: inside(() => form.useAsErrorDismiss()),
    useAsFieldScope: inside(() => form.useAsFieldScope()),
    useAsLevel: inside(() => form.useAsLevel()),
    useAsPath: inside(() => form.useAsPath()),
    useAsUnionVariant: inside(() => form.useAsUnionVariant()),
    useAsValueAt: inside(() => form.useAsValueAt("address")),
    useAsSibling: inside(() => form.useAsSibling("address")),
    useAsNestedSections: inside(() => form.useAsNestedSections()),
    useAsSection: inside(() => form.useAsSection({ path: "address", level: 1 })),
    useAsBusyFocus: inside(() => form.useAsBusyFocus(useRef(null), false)),
    useAsFocusFirstAfter: inside(() => form.useAsFocusFirstAfter()),
    useAsFocusReturn: inside(() => form.useAsFocusReturn(false)),
    useAsOptionalAddFlow: inside(() => form.useAsOptionalAddFlow({ path: "address" })),
    useAsDropdown: inside(() => form.useAsDropdown({ locked: false })),
    useAsOutsidePress: inside(() =>
      form.useAsOutsidePress(
        true,
        () => true,
        () => {},
      ),
    ),
    useAsControlUse: inside(() => form.useAsControlUse(() => {})),
    useAsGroupUse: inside(() => form.useAsGroupUse(() => {})),
    useAsTextInput: inside(() => form.useAsTextInput("a", () => {}, { type: "text" })),
    useAsNumberInput: inside(() =>
      form.useAsNumberInput({ ...control<number>(1200), prefix: "$" }),
    ),
    useAsDecimalInput: inside(() =>
      form.useAsDecimalInput({ ...control<number>(1200), prefix: "$" }),
    ),
    useAsDecimal: inside(() => form.useAsDecimal({ ...control<string>("12.50"), scale: 2 })),
    useAsDate: inside(() =>
      form.useAsDate({ ...control<string>("2026-01-02"), kind: "date", field: name() }),
    ),
    useAsTriStateCheckbox: inside(() => form.useAsTriStateCheckbox(control<boolean>(true))),
    useAsTags: inside(() => form.useAsTags(control(["a", "b"]))),
    useAsPicker: inside(() =>
      form.useAsPicker({
        items: [{ id: "a" }, { id: "b" }],
        getKey: (item) => item.id,
        isSelected: (item) => item.id === "a",
        onPick: () => {},
        open: true,
        onOpenChange: () => {},
      }),
    ),
    useAsValueHelp: inside(() =>
      form.useAsValueHelp({ ...control<unknown>("BER"), info: DICTIONARY, open: true }),
    ),
    "useAsValueHelp: a new binding": inside(() =>
      form.useAsValueHelp({ ...control<unknown>("BER"), info: { ...DICTIONARY }, open: true }),
    ),
    useAsRefPicker: inside(() =>
      form.useAsRefPicker({
        ...control<unknown>("BER"),
        displayText: () => "Berlin",
        valueHelp: { ...DICTIONARY },
      }),
    ),
    useAsLocale: inside(() => form.useAsLocale()),
    "useAsLocale: a provider": (counter) =>
      function Page(): ReactNode {
        counter.one();
        const { t } = form.useAsLocale();
        const { def, formData } = form.useAsFormDef(ProfileForm);
        return (
          <AsLocaleProvider locale="en" translate={(id) => `${id}!`}>
            <AsForm
              def={def}
              formData={formData}
              types={types}
              renderHeader={() => t("UI_CANCEL")}
            />
          </AsLocaleProvider>
        );
      },
    useAsModelTexts: inside(() => form.useAsModelTexts()),
    useValueHelpTexts: inside(() => {
      const texts = form.useValueHelpTexts(clientFactory);
      form.useTracked(() => texts.text(name() as never, "a"));
    }),
    useTracked: inside(() => {
      const { displayText } = form.useAsFieldScope();
      form.useTracked(() => ({ text: displayText(name(), "Ada") }));
      form.useTracked(() => [1, 2]);
    }),
    AsFieldScope: inside(() => {
      const { position } = form.useAsField(again(fieldOf(PROFILE, "address")));
      return <AsFieldScope position={position}>{null}</AsFieldScope>;
    }),
  },
  { mount: 6, again: 3 },
);
