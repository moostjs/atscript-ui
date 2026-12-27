import { defineConfig } from "vitepress";
import llmstxtPlugin from "vitepress-plugin-llmstxt";
import { codeParts } from "./code-parts";
import {
  frameworkBlocks,
  frameworkHead,
  frameworkPage,
  frameworkPageHead,
  labelledBlocks,
  react,
  searchBoost,
  searchSections,
  vue,
} from "./frameworks";
import { pictureBlocks } from "./pictures";

const atscriptGrammar = {
  name: "atscript",
  scopeName: "source.atscript",
  fileTypes: ["atscript", "as"],
  patterns: [
    { include: "#annotation-with-args" },
    { include: "#annotations" },
    { include: "#comments" },
    { include: "#strings" },
    { include: "#property-names" },
    { include: "#import-statement" },
    { include: "#keywords" },
    { include: "#numbers" },
    { include: "#operators" },
    { include: "#punctuation" },
    { include: "#global-types" },
  ],
  repository: {
    comments: {
      patterns: [
        { name: "comment.line.double-slash.atscript", match: "//.*$" },
        {
          name: "comment.block.atscript",
          begin: "/\\*",
          end: "\\*/",
          patterns: [
            {
              match: "\\*/",
              name: "invalid.illegal.stray.end-of-comment.atscript",
            },
          ],
        },
      ],
    },
    strings: {
      patterns: [{ match: "'([^']*)'|\"([^\"]*)\"", name: "string.quoted.atscript" }],
    },
    "import-statement": {
      patterns: [
        {
          name: "meta.import.statement",
          begin: "(?<![A-Za-z0-9_$])\\bimport\\b(?!\\s*[:=])",
          beginCaptures: {
            "0": { name: "keyword.control.import.atscript" },
          },
          end: "(?=;|$)",
          patterns: [
            { match: "\\bfrom\\b", name: "keyword.control.from.atscript" },
            {
              begin: "\\{",
              beginCaptures: { "0": { name: "punctuation.section.braces" } },
              end: "\\}",
              endCaptures: { "0": { name: "punctuation.section.braces" } },
              patterns: [
                {
                  name: "entity.name.type.atscript",
                  match: "\\b[A-Za-z_$][A-Za-z0-9_$]*\\b",
                },
              ],
            },
            {
              match: "'([^']*)'|\"([^\"]*)\"",
              name: "string.quoted.import.atscript",
            },
          ],
        },
      ],
    },
    keywords: {
      patterns: [
        {
          match: "(?<![A-Za-z0-9_$])\\bexport\\b(?!\\s*[:=])",
          name: "keyword.control.export.atscript",
        },
        {
          match: "(\\b(?:type|interface)\\b)\\s+([A-Za-z_][A-Za-z0-9_]*)",
          captures: {
            "1": { name: "storage.type.atscript" },
            "2": { name: "entity.name.type.atscript" },
          },
        },
        {
          match:
            "(\\bannotate\\b)\\s+([A-Za-z_][A-Za-z0-9_]*)(?:\\s+(as)\\s+([A-Za-z_][A-Za-z0-9_]*))?",
          captures: {
            "1": { name: "storage.type.atscript" },
            "2": { name: "entity.name.type.atscript" },
            "3": { name: "keyword.control.as.atscript" },
            "4": { name: "entity.name.type.atscript" },
          },
        },
      ],
    },
    numbers: {
      patterns: [{ name: "constant.numeric.atscript", match: "\\b\\d+(\\.\\d+)?\\b" }],
    },
    operators: {
      patterns: [{ name: "keyword.operator.atscript", match: "[|&=?]" }],
    },
    annotations: {
      patterns: [{ name: "keyword.control.at-rule.atscript", match: "@[A-Za-z0-9_.]+" }],
    },
    "annotation-with-args": {
      patterns: [
        {
          begin: "(@[A-Za-z0-9_.]+)",
          beginCaptures: {
            "1": { name: "keyword.control.at-rule.atscript" },
          },
          end: "(?=$|\\n|\\r|;)",
          patterns: [
            { name: "constant.numeric.atscript", match: "\\b\\d+(\\.\\d+)?\\b" },
            {
              name: "string.quoted.single.atscript",
              begin: "'",
              end: "(?:'|\\n)",
              patterns: [{ match: "\\\\.", name: "constant.character.escape.atscript" }],
            },
            {
              name: "string.quoted.double.atscript",
              begin: '"',
              end: '(?:"|\\n)',
              patterns: [{ match: "\\\\.", name: "constant.character.escape.atscript" }],
            },
            {
              name: "constant.language.boolean.atscript",
              match: "\\b(?:true|false|undefined|null)\\b",
            },
          ],
        },
      ],
    },
    punctuation: {
      patterns: [
        { name: "punctuation.separator.comma.atscript", match: "," },
        { name: "punctuation.terminator.statement.atscript", match: ";" },
        { name: "punctuation.separator.key-value.atscript", match: ":" },
        { name: "punctuation.section.parens.begin.atscript", match: "\\(" },
        { name: "punctuation.section.parens.end.atscript", match: "\\)" },
        { name: "punctuation.section.braces.begin.atscript", match: "\\{" },
        { name: "punctuation.section.braces.end.atscript", match: "\\}" },
        { name: "punctuation.section.brackets.begin.atscript", match: "\\[" },
        { name: "punctuation.section.brackets.end.atscript", match: "\\]" },
      ],
    },
    "global-types": {
      patterns: [
        {
          name: "support.type.primitive.atscript",
          match:
            "\\b(?:number|string|boolean|void|undefined|null|never|any|unknown|bigint|symbol)\\b(?!\\s*:)",
        },
        {
          name: "support.type.semantic.atscript",
          match: "\\b(string|number|boolean|mongo)\\.(\\w+)\\b",
          captures: {
            "1": { name: "support.type.primitive.atscript" },
            "2": { name: "support.type.semantic.atscript" },
          },
        },
      ],
    },
    "property-names": {
      patterns: [
        {
          name: "variable.other.property.atscript",
          match: "\\b([A-Za-z_$][A-Za-z0-9_$]*)\\b(?=\\s*:)",
        },
        {
          name: "variable.other.property.optional.atscript",
          match: "\\b([A-Za-z_$][A-Za-z0-9_$]*)\\b(?=\\?\\s*:)",
        },
      ],
    },
  },
};

const guideSidebar = [
  {
    text: "Getting Started",
    items: [
      { text: "What Is Atscript UI", link: "/guide/what" },
      { text: "Your Design, Our Logic", link: "/guide/your-design" },
      { text: "Why Atscript UI", link: "/guide/why" },
      { text: "Quick Start", link: "/guide/quick-start" },
      { text: "Core Concepts", link: "/guide/" },
    ],
  },
  {
    text: "Set Up",
    items: [
      vue("Installation", "/guide/installation"),
      react("Installation", "/guide/installation-react"),
      react("Next.js", "/guide/nextjs"),
      { text: "The .as File", link: "/guide/the-as-file" },
      { text: "A Server for Tables and Forms", link: "/guide/server" },
      { text: "Bundle Size", link: "/guide/bundle-optimization" },
    ],
  },
  react("React", [
    { text: "What Stays the Same", link: "/guide/react-renders" },
    { text: "Functions That Throw or Render Without End", link: "/guide/react-errors" },
  ]),
  {
    text: "Languages",
    items: [
      { text: "Language & Translations", link: "/guide/i18n" },
      { text: "Texts of Your Types", link: "/guide/i18n-types" },
      { text: "Translations on the Server", link: "/guide/i18n-server" },
    ],
  },
  {
    text: "Resources",
    items: [{ text: "AI Skill", link: "/guide/ai-skill" }],
  },
];

const formsSidebar = [
  {
    text: "Start",
    items: [
      { text: "Overview", link: "/forms/" },
      { text: "Your First Form", link: "/forms/hello-world" },
      { text: "An Edit Page from Start to End", link: "/forms/canonical-example" },
    ],
  },
  {
    text: "Fields",
    items: [
      { text: "Field Types", link: "/forms/field-types" },
      { text: "Choices, Lists and Tags", link: "/forms/choices" },
      { text: "Numbers, Currencies and Units", link: "/forms/locale" },
      { text: "Grid Layout", link: "/forms/grid-layout" },
      { text: "Dynamic Fields", link: "/forms/dynamic-fields" },
      { text: "Actions", link: "/forms/actions" },
    ],
  },
  {
    text: "Structure",
    items: [
      { text: "Nested Objects", link: "/forms/nested-objects" },
      { text: "Open and Close Sections", link: "/forms/sections" },
      { text: "Arrays", link: "/forms/arrays" },
      { text: "Unions", link: "/forms/unions" },
      { text: "Tuples", link: "/forms/tuples" },
    ],
  },
  {
    text: "Rules and Errors",
    items: [
      { text: "Validation", link: "/forms/validation" },
      { text: "Optional and Empty Fields", link: "/forms/optional-fields" },
      { text: "Errors from the Server", link: "/forms/errors" },
      { text: "Submit, Reset and Load from Code", link: "/forms/form-control" },
    ],
  },
  {
    text: "References",
    items: [
      { text: "Pick a Record", link: "/forms/references" },
      { text: "Pick from a Dictionary", link: "/forms/reference-bindings" },
      { text: "Dropdowns and Picker Dialogs", link: "/forms/reference-lists" },
      { text: "Codes with a Text", link: "/forms/reference-texts" },
    ],
  },
  {
    text: "Edit and Save",
    items: [
      { text: "Change Tracking", link: "/forms/change-tracking" },
      { text: "Save and Conflicts", link: "/forms/saving-edits" },
      { text: "Keep Unfinished Work", link: "/forms/keep-unfinished" },
      { text: "Mark Changed Fields", link: "/forms/changed-marks" },
      { text: "What the Patch Holds", link: "/forms/patch-rules" },
    ],
  },
  {
    text: "Your Own Components",
    items: [
      { text: "What You Can Replace", link: "/forms/customization" },
      { text: "Your Own Field Component", link: "/forms/custom-components" },
      { text: "Components That Hold Fields", link: "/forms/container-components" },
      { text: "Your Own Array, Union or Tuple", link: "/forms/own-structures" },
      { text: "Collapsible Sections", link: "/forms/collapsible-sections" },
      { text: "A Form in Your Own Layout", link: "/forms/own-ui" },
      vue("Composables Only with Vue", "/forms/own-ui-vue"),
      react("Hooks Only with React", "/forms/own-ui-react"),
      { text: "Sign-In Components", link: "/forms/aooth-components" },
      { text: "Passkeys", link: "/forms/passkeys" },
    ],
  },
  { text: "Reference", items: [{ text: "Form Annotations", link: "/forms/annotations" }] },
];

const tablesSidebar = [
  {
    text: "Start",
    items: [
      { text: "Overview", link: "/tables/" },
      { text: "Your First Table", link: "/tables/hello-world" },
      { text: "The State of a Table", link: "/tables/state" },
    ],
  },
  {
    text: "Rows",
    items: [
      { text: "Rows from Your Own Server", link: "/tables/query-function" },
      { text: "Rows You Already Have", link: "/tables/local-rows" },
      { text: "Filters the User Cannot Remove", link: "/tables/forced-scope" },
      { text: "Pages", link: "/tables/pagination" },
      { text: "Scroll Thousands of Rows", link: "/tables/window-table" },
      { text: "Refresh and Failures", link: "/tables/refresh" },
      { text: "Without a Network", link: "/tables/offline" },
      { text: "Sorting", link: "/tables/sorting" },
      { text: "Search", link: "/tables/search" },
    ],
  },
  {
    text: "Filters",
    items: [
      { text: "Filters", link: "/tables/filtering" },
      { text: "Date Filters", link: "/tables/date-filters" },
      { text: "Pick Filter Values from a List", link: "/tables/filter-pickers" },
      { text: "Labels for Values", link: "/tables/value-labels" },
      { text: "Conditions No Field Can Hold", link: "/tables/custom-conditions" },
      { text: "Filter Controls of Your Own", link: "/tables/own-filters" },
    ],
  },
  {
    text: "Columns and Cells",
    items: [
      { text: "Order, Width, Visibility", link: "/tables/config-dialog" },
      { text: "Built-in Cells", link: "/tables/cells" },
      { text: "Cells of Your Own", link: "/tables/custom-cells" },
      { text: "Quick View of a Record", link: "/tables/quick-view" },
      { text: "Fields a Cell Needs", link: "/tables/extra-fields" },
      { text: "Columns the Server Does Not Know", link: "/tables/display-columns" },
    ],
  },
  {
    text: "Totals",
    items: [
      { text: "Totals per Group", link: "/tables/totals" },
      { text: "KPI Tiles", link: "/tables/kpis" },
      { text: "Charts", link: "/tables/charts" },
      { text: "Totals in Your Own Design", link: "/tables/own-totals" },
      { text: "Your Own Chart", link: "/tables/own-charts" },
    ],
  },
  {
    text: "Actions and Selection",
    items: [
      { text: "Actions", link: "/tables/actions" },
      { text: "Who May Do What", link: "/tables/action-availability" },
      { text: "Actions That Are Links", link: "/tables/action-links" },
      { text: "Actions of One Screen", link: "/tables/row-actions" },
      { text: "Your Own Action Button", link: "/tables/run-actions" },
      { text: "Selection", link: "/tables/selection" },
      { text: "Select All Matching Rows", link: "/tables/select-all-matching" },
      { text: "Export", link: "/tables/export" },
      { text: "Export Dialog", link: "/tables/export-dialog" },
      { text: "Export on the Server", link: "/tables/export-server" },
    ],
  },
  {
    text: "Links and Saved Views",
    items: [
      { text: "The Table in the Address", link: "/tables/url-state" },
      { text: "Links to a View", link: "/tables/url-links" },
      { text: "Other Keys in the Address", link: "/tables/url-keys" },
      { text: "Saved Views", link: "/tables/presets" },
      { text: "How Saved Views Behave", link: "/tables/preset-rules" },
      { text: "Settings of the User", link: "/tables/app-prefs" },
      { text: "Saved Views on the Server", link: "/tables/server-presets" },
      { text: "Saved Views without a Server", link: "/tables/browser-presets" },
      { text: "Fields Hidden by Role", link: "/tables/hidden-fields" },
    ],
  },
  {
    text: "Your Design",
    items: [
      { text: "Replace Parts of a Table", link: "/tables/customization" },
      { text: "Dialogs of Your Own", link: "/tables/own-dialogs" },
      { text: "Your Own Table UI", link: "/tables/own-ui" },
      vue("Your Own Table Markup", "/tables/own-table-vue"),
      react("Your Own Table Markup", "/tables/own-table-react"),
    ],
  },
  {
    text: "The App Around It",
    items: [
      { text: "Edit Forms and Concurrent Changes", link: "/tables/edit-form-occ" },
      { text: "Routes and Menu from Your Models", link: "/tables/model-routes" },
    ],
  },
  { text: "Reference", items: [{ text: "Table Annotations", link: "/tables/annotations" }] },
];

const workflowsSidebar = [
  {
    text: "Start",
    items: [
      { text: "Overview", link: "/workflows/" },
      { text: "Quick Start", link: "/workflows/hello-world" },
    ],
  },
  {
    text: "On the Server",
    items: [
      { text: "Write the Workflow", link: "/workflows/server-authoring" },
      { text: "Form Input & Errors", link: "/workflows/form-input" },
      { text: "Actions", link: "/workflows/actions" },
      { text: "Pass Context to the Form", link: "/workflows/context" },
    ],
  },
  {
    text: "State and Links",
    items: [
      { text: "Choose Where the State Lives", link: "/workflows/state-persistence" },
      { text: "Store Runs in Your Database", link: "/workflows/store" },
      { text: "Pause for an Email", link: "/workflows/outlets-resume" },
      { text: "Links and Reloads", link: "/workflows/reloads" },
      { text: "Keep the Token Yourself", link: "/workflows/own-token-storage" },
    ],
  },
  {
    text: "On the Page",
    items: [
      { text: "The Workflow on the Page", link: "/workflows/client" },
      { text: "Starts, Retries, Expired Runs", link: "/workflows/start-and-expire" },
      { text: "Finish Screens", link: "/workflows/finish-screens" },
      { text: "Your Own Workflow UI", link: "/workflows/own-ui" },
    ],
  },
  { text: "Recipe", items: [{ text: "A Checkout from Start to End", link: "/workflows/recipes" }] },
];

const stylingSidebar = [
  {
    text: "Styling",
    items: [
      { text: "Overview", link: "/styling/" },
      { text: "Theme & Palette", link: "/styling/theme" },
      { text: "Touch Screens", link: "/styling/touch" },
      { text: "Change the Style of a Part", link: "/styling/shortcuts" },
      { text: "Styles for Your Own Markup", link: "/styling/own-markup" },
      { text: "Icons", link: "/styling/icons" },
      { text: "Pre-built CSS", link: "/styling/prebuilt-css" },
    ],
  },
];

const apiSidebar = [
  {
    text: "Look Up",
    items: [
      { text: "All Exports", link: "/api/" },
      { text: "Messages & Error Codes", link: "/api/errors" },
      { text: "UI Text Codes", link: "/api/ui-text-codes" },
      { text: "Form Annotations", link: "/forms/annotations" },
      { text: "Table Annotations", link: "/tables/annotations" },
    ],
  },
  vue("Vue 3", [
    { text: "@atscript/vue-form", link: "/api/vue-form" },
    { text: "Helpers for Your Own Controls", link: "/api/vue-form-controls" },
    { text: "@atscript/vue-table", link: "/api/vue-table" },
    { text: "Table State & Composables", link: "/api/vue-table-state" },
    { text: "@atscript/vue-wf", link: "/api/vue-wf" },
    { text: "@atscript/vue-aooth", link: "/api/vue-aooth" },
  ]),
  react("React 19", [
    { text: "@atscript/react-form", link: "/api/react-form" },
    { text: "Helpers for Your Own Controls", link: "/api/react-form-controls" },
    { text: "@atscript/react-table", link: "/api/react-table" },
    { text: "Table State & Hooks", link: "/api/react-table-state" },
    { text: "@atscript/react-wf", link: "/api/react-wf" },
    { text: "@atscript/react-aooth", link: "/api/react-aooth" },
  ]),
  {
    text: "Server (Moost)",
    items: [
      { text: "@atscript/moost-wf", link: "/api/moost-wf" },
      { text: "@atscript/moost-ui-presets", link: "/api/moost-ui-presets" },
    ],
  },
  {
    text: "Shared Functions",
    items: [
      { text: "@atscript/ui", link: "/api/ui" },
      { text: "Form Functions", link: "/api/ui-forms" },
      { text: "Value Help", link: "/api/ui-value-help" },
      { text: "Table Definition & Routes", link: "/api/ui-tables" },
      { text: "Values & Texts", link: "/api/ui-values" },
      { text: "Clients & the Meta Cache", link: "/api/ui-clients" },
      { text: "@atscript/ui-table", link: "/api/ui-table" },
      { text: "Table State in the URL", link: "/api/ui-table-url" },
      { text: "Presets & Preferences", link: "/api/ui-table-presets" },
      { text: "@atscript/ui-fns", link: "/api/ui-fns" },
      { text: "@atscript/ui-styles", link: "/api/ui-styles" },
    ],
  },
];

const notPages = ["superpowers/**", "README.md"];

export default defineConfig({
  sitemap: { hostname: "https://ui.atscript.dev" },
  // One address per page for search engines: the same as in the sitemap.
  transformHead: ({ pageData }) => {
    if (pageData.isNotFound) return [frameworkPageHead(pageData)];
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, "");
    return [
      ["link", { rel: "canonical", href: `https://ui.atscript.dev/${path}` }],
      frameworkPageHead(pageData),
    ];
  },
  transformPageData: (pageData, { siteConfig }) => frameworkPage(pageData, siteConfig.srcDir),
  title: "Atscript UI",
  description:
    "Forms, tables and workflow steps rendered from annotated types, with components for Vue 3 and React 19.",
  lang: "en-US",
  lastUpdated: true,
  cleanUrls: true,
  srcExclude: notPages,

  vite: {
    plugins: [
      llmstxtPlugin({
        hostname: "https://ui.atscript.dev",
        // `srcExclude` is not known to it.
        ignore: notPages,
        // The home page is a component: of its Markdown only the description is worth reading.
        transform: ({ page }) => ({
          ...page,
          content: labelledBlocks(page.content.replace(/<script setup>[^]*<HomePage \/>/, "")),
        }),
      }),
    ],
  },

  head: [
    frameworkHead,
    ["link", { rel: "icon", href: "/logo.svg" }],
    ["meta", { name: "theme-color", content: "#471AEC" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "Atscript UI for Vue and React" }],
    [
      "meta",
      {
        property: "og:description",
        content:
          "Forms, tables and workflow steps rendered from annotated types, with components for Vue 3 and React 19.",
      },
    ],
  ],

  markdown: {
    theme: { light: "github-light", dark: "github-dark" },
    lineNumbers: true,
    config: (md) => {
      frameworkBlocks(md);
      pictureBlocks(md);
      // Without `v-pre`, a `{{ … }}` in the inline code of a page is run by Vue.
      const inline = md.renderer.rules.code_inline!;
      md.renderer.rules.code_inline = (...args) =>
        inline(...args).replace(/^<code(?! v-pre)/, "<code v-pre");
    },
    codeTransformers: [codeParts],
    languages: ["typescript", "javascript", "json", "bash", "vue", "tsx", atscriptGrammar as any],
  },

  themeConfig: {
    logo: "/logo.svg",
    siteTitle: "Atscript UI",

    nav: [
      { text: "Guide", link: "/guide/what", activeMatch: "/guide/" },
      { text: "Forms", link: "/forms/" },
      { text: "Tables", link: "/tables/" },
      { text: "Workflows", link: "/workflows/" },
      { text: "Styling", link: "/styling/" },
      { text: "Reference", link: "/api/", activeMatch: "/api/" },
    ],

    sidebar: {
      "/guide/": guideSidebar,
      "/forms/": formsSidebar,
      "/tables/": tablesSidebar,
      "/workflows/": workflowsSidebar,
      "/styling/": stylingSidebar,
      "/api/": apiSidebar,
    },

    socialLinks: [{ icon: "github", link: "https://github.com/moostjs/atscript-ui" }],

    search: {
      provider: "local",
      options: {
        miniSearch: {
          _splitIntoSections: searchSections,
          searchOptions: { boostDocument: searchBoost },
        },
      },
    },

    editLink: {
      pattern: "https://github.com/moostjs/atscript-ui/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },

    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2025-present Artem Maltsev",
    },
  },
});
