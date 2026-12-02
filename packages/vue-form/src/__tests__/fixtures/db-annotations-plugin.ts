import { AnnotationSpec, type TAtscriptPlugin } from "@atscript/core";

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
            column: {
              version: new AnnotationSpec({
                description: "Optimistic-concurrency version column.",
                nodeType: ["prop"],
              }),
            },
            rel: {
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
