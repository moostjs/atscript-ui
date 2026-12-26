import { AnnotationSpec, type TAtscriptPlugin } from "@atscript/core";

const amountSpec = (name: string, digits?: string) =>
  new AnnotationSpec({
    description: "Currency of an amount.",
    nodeType: ["prop"],
    argument: digits
      ? [
          { name, type: "string" },
          { name: digits, type: "number", optional: true },
        ]
      : { name, type: "string" },
  });

/**
 * Minimal test-only ATScript plugin registering the `@db.*` annotations used by
 * the change-tracking fixtures (`patch-forms.as`) and the value-help
 * dictionaries of `ref-fill-forms.as` (`@db.http.path`).
 *
 * vue-form does NOT depend on `@atscript/db` at runtime — `@atscript/ui`'s diff
 * engine reads these annotation keys generically off the annotated type — so we
 * declare just enough here for the parser to accept the fixtures, rather than
 * pulling in `@atscript/db/plugin` as a dependency.
 *
 * Imported by BOTH `atscript.config.mts` (the `unplugin-atscript` transform that
 * compiles `.as` imports at test time) AND `global-setup.ts` (`prepareFixtures`),
 * so the two parser passes agree on the annotation set.
 */
export function dbAnnotationsPlugin(): TAtscriptPlugin {
  return {
    name: "db-annotations-test",
    config() {
      return {
        annotations: {
          db: {
            table: new AnnotationSpec({
              description: "Database table of the type.",
              nodeType: ["interface"],
              argument: { name: "name", type: "string" },
            }),
            writeOnly: new AnnotationSpec({
              description: "A secret: the server never sends it.",
              nodeType: ["prop"],
            }),
            // Fields the database fills on insert (`db-defaults.spec.ts`).
            default: {
              $self: new AnnotationSpec({
                description: "Static database default.",
                nodeType: ["prop"],
                argument: { name: "value", type: "value" },
              }),
              uuid: new AnnotationSpec({
                description: "UUID database default.",
                nodeType: ["prop"],
              }),
              increment: new AnnotationSpec({
                description: "Auto-increment database default.",
                nodeType: ["prop"],
              }),
            },
            onUpdate: {
              now: new AnnotationSpec({
                description: "Update stamp the server sets on every update.",
                nodeType: ["prop"],
              }),
            },
            unit: new AnnotationSpec({
              description: "Unit of measure.",
              nodeType: ["prop"],
              argument: { name: "unit", type: "string" },
            }),
            // Amounts: `currency` is a code or, with `.ref`, the field that holds one.
            amount: {
              currency: {
                $self: amountSpec("currency"),
                ref: amountSpec("field"),
              },
              minor: {
                $self: amountSpec("currency", "digits"),
                ref: amountSpec("fieldName", "digits"),
              },
            },
            column: {
              version: new AnnotationSpec({
                description: "Optimistic-concurrency version column.",
                nodeType: ["prop"],
              }),
              precision: new AnnotationSpec({
                description: "Decimal precision and scale of the stored column.",
                nodeType: ["prop"],
                argument: [
                  { name: "precision", type: "number" },
                  { name: "scale", type: "number" },
                ],
              }),
            },
            rel: {
              FK: new AnnotationSpec({
                description: "Foreign key: the row of another table this one points to.",
                nodeType: ["prop"],
              }),
              from: new AnnotationSpec({
                description: "Navigation field: rows of another table pointing here.",
                nodeType: ["prop"],
              }),
              to: new AnnotationSpec({
                description: "Navigation field: the row this one points to.",
                nodeType: ["prop"],
              }),
            },
            http: {
              path: new AnnotationSpec({
                description: "Controller path of a value-help dictionary.",
                nodeType: ["interface"],
                argument: { name: "path", type: "string" },
              }),
            },
            // Fields a create or an update may not set (`write-mode-form.spec.ts`).
            writable: {
              create: new AnnotationSpec({
                description: "Set by a create only.",
                nodeType: ["prop"],
              }),
              update: new AnnotationSpec({
                description: "Set by an update only.",
                nodeType: ["prop"],
              }),
            },
            patch: {
              strategy: new AnnotationSpec({
                description: "Nested-object patch strategy ('merge' | 'replace').",
                nodeType: ["prop", "type"],
                argument: { name: "strategy", type: "string" },
              }),
            },
          },
        },
      };
    },
  };
}
