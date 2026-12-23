import { DemoPage } from "../components/demo-page";

const variations: [path: string, title: string, description: string][] = [
  [
    "nested-collapsible",
    "Nested · collapsible sections",
    "Deeply nested objects as sections that open and close.",
  ],
  [
    "card-wrapped",
    "Card-wrapped form · full-bleed dividers",
    "A whole form inside the app's own padded card.",
  ],
  ["optional-fields", "Optional fields · all types", "Every field type, all marked optional."],
  ["nested-optionals", "Nested optional structs", "Five optional structs inside each other."],
  ["grid-layout", "Grid layout", "12-col grid with col/row span, aliases and a mobile fallback."],
  [
    "alt-actions",
    "Alt actions · text, push-down & align",
    "Buttons of the form that do not submit it.",
  ],
  [
    "array-showcase",
    "Array showcase",
    "Optional and required arrays of primitives and objects, plus a nested array.",
  ],
  [
    "change-tracking",
    "Change tracking · live patch",
    "What differs from the loaded record, as a patch for the database.",
  ],
  ["tuples", "Tuples", "Fixed-length, mixed-type tuples."],
  ["unions", "Unions / variants", "Unions with a switch between their variants."],
  [
    "error-dismissal",
    "Error dismissal & loading",
    "Errors of the server, the form's banner and the loading overlay.",
  ],
  [
    "measurements",
    "Measurements",
    "Numbers and decimals with a currency, a unit, a prefix or a suffix.",
  ],
  ["measurements-optional", "Optional numeric inputs", "The same, every field optional."],
  ["dates", "Dates", "Date, datetime, and time inputs, stored as text or as a timestamp."],
  [
    "adornments",
    "Adornments matrix",
    "Every input type × every prefix/suffix × icon/text combination.",
  ],
  [
    "aooth-components",
    "Aooth components",
    "Consents, password policies and sign-in providers, all from the server.",
  ],
  ["custom-components", "Custom components", "The app's own components by field type and by name."],
  ["dynamic-form", "Dynamic fn-driven props", "Every @ui.form.fn.* annotation."],
  ["value-help", "Value help", "A picker narrowed by another field, picks that fill other fields."],
  ["own-components", "No UI of ours", "A form with the hooks alone and markup of the app."],
];

export default function Page() {
  return (
    <DemoPage
      title="Form variations"
      lead="Stand-alone test pages for every aspect of form rendering — no authentication required."
      width="max-w-3xl"
      back={["/", "← home"]}
    >
      <ul className="flex flex-col gap-$s p-0 list-none m-0">
        {variations.map(([path, title, description]) => (
          <li key={path}>
            <a
              href={`/forms-demo/${path}`}
              className="layer-0 border-1 rounded-r2 p-$m flex flex-col gap-$xxs cursor-pointer hover:bg-current/5"
            >
              <h3 className="text-body-l font-600 m-0">{title}</h3>
              <p className="text-callout text-current-muted m-0">{description}</p>
            </a>
          </li>
        ))}
      </ul>
    </DemoPage>
  );
}
