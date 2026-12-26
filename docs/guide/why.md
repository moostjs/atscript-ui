---
description: Which problem Atscript UI solves, how it differs from JSON Forms, react-jsonschema-form and TanStack Table, when to choose it, also with your own design system, and when not to.
---

# Why Atscript UI

Think of the orders in a back office. Somebody writes the list of their fields for the form, then again as columns of the table, and once more as rules on the server. When an order gets a new field, all three change, and one of them is forgotten.

With Atscript UI the [type](./the-as-file) is the list. A field that you add there is in the form, in the table and in the rules.

## What is different

- **One description for more than forms.** The same `.as` file makes the form, the table, the filters and, with [Atscript DB](https://db.atscript.dev/guide/what), the table in the database and its API.
- **The browser and the server check the same rules.** `@expect.min 1` counts in the form and [on your server](https://atscript.dev/packages/typescript/validation).
- **Tables work with many rows.** Sorting, filtering and paging happen on the server, and a [scrolling table](/tables/window-table) loads more rows as the user scrolls.
- **It is logic first; the look is yours.** Change the [colors](/styling/theme), [one part](/styling/shortcuts) or [one field](/forms/custom-components), or write [all the markup yourself](./your-design). The checks, the filters and the rest stay the same.
- **Vue and React have the same components**, for the same types. A form can be [markup that is all yours](/forms/own-ui) in both. For [your own table](/tables/own-ui) there is a difference: React has a hook for nearly every part, such as the filter bar or the menu of a column. With Vue, your component reads and changes [the state of the table](/tables/state) itself, and has ready composables for single jobs, such as the search or a filter.

## Compared with other libraries

|                        | Atscript UI                                                                  | [JSON Forms](https://jsonforms.io/docs/)                                                                | [react-jsonschema-form](https://rjsf-team.github.io/react-jsonschema-form/docs/)                                                  | [TanStack Table](https://tanstack.com/table/latest/docs/overview) |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| What it makes          | forms, tables, multi-step forms                                              | forms                                                                                                   | forms                                                                                                                             | the logic of tables                                               |
| You describe fields in | annotated types                                                              | a JSON Schema and a UI schema                                                                           | a JSON Schema and a `uiSchema`                                                                                                    | column definitions in code                                        |
| Works with             | Vue, React                                                                   | [React, Angular, Vue](https://jsonforms.io/docs/renderer-sets)                                          | React                                                                                                                             | many frameworks                                                   |
| Ready-made look        | one, with [your colors](/styling/theme), or [markup of yours](./your-design) | [Material UI, Angular Material, Vuetify (preview), plain HTML](https://jsonforms.io/docs/renderer-sets) | [Material UI, Ant Design, Chakra, Mantine, shadcn and more](https://rjsf-team.github.io/react-jsonschema-form/docs/usage/themes/) | none: you write the markup                                        |
| Build step             | needed, for the types                                                        | not needed for a schema                                                                                 | not needed for a schema                                                                                                           | not needed                                                        |

## When to choose it

- Your app has many forms and tables over its own data: a back office, an admin area, a business app.
- You use Atscript DB or [Moost](https://moost.org/moost/what), or start a server anyway.
- Several people build screens, and all of them should look and behave alike.

## When not to

- **You use neither Vue 3 nor React 19.** There are components for these two only.
- **You have one or two small forms, and no type of the data.** A contact form with three inputs is written faster by hand. A design of its own is no reason: [the markup can be yours](./your-design).
- **Your forms are data.** If users build forms while the app runs, a library for JSON Schema fits better.
- **You want ready-made fields for Material UI or Ant Design.** There are none here. You can use their components: write one component for each [kind of field](/forms/customization#all-fields-of-a-kind), and all your forms take it. The two libraries for JSON Schema above bring such fields along.
- **You cannot have a build step.** `.as` files [are compiled](https://atscript.dev/packages/typescript/code-generation).
- **Your server is not made with Atscript.** Tables then need [a function of yours](/tables/query-function) that answers their queries. Workflows need a Node.js server with Moost.
- **Your tables must be in the HTML of the server.** A table asks for its rows in the browser. [Forms are rendered](./nextjs#in-the-html) on the server.
- **Your React app must not load a second library for state.** The React packages bring the package `vue` along for their [state](./installation-react#pick-your-packages).
- **You want a big community.** Atscript is a small project, and you will find few answers and courses.

## Next steps

- [Quick Start](./quick-start): a form on the page, step by step
- [Core Concepts](./): the words that this documentation uses
- [Styling](/styling/): what you can change about the look
