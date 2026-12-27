# Pre-built CSS

Finished stylesheets for apps without UnoCSS. Import is in [SKILL.md](../SKILL.md#pre-built-stylesheet), the reset first.

| `@atscript/ui-styles/css/…` | For                     | Gzipped     |
| --------------------------- | ----------------------- | ----------- |
| `all`                       | everything              | about 60 KB |
| `form`                      | forms only              | about 15 KB |
| `table`                     | tables only             | about 55 KB |
| `wf`                        | workflows only          | about 15 KB |
| `aooth`                     | sign-in components only | about 15 KB |

- **Take one, not two**: each is complete. Forms and tables together: `all`.
- UnoCSS is about the same size: the reason to take it is the theme, not the size.
- Colors, radius and icons are fixed: there is no variable for them. The font of numbers has one: `:root { --as-digits-font: … }`. Dark mode, with the CSS that the page itself needs, and touch sizes: [theming.md](theming.md#dark-mode).
- Without a bundler, link `@unocss/reset/tailwind.css` and `@atscript/ui-styles/dist/css/all.css`, copied from `node_modules`.

## The reset, with Tailwind

- **Tailwind 3** brings one: no second one.
- **Tailwind 4** brings one that gives borders the color of the text. Add:

```css
@layer base {
  *,
  ::before,
  ::after {
    border-color: var(--un-default-border-color);
  }
}
```

## What the files hold

Only the classes that our components use. In your own markup these do nothing, so write plain CSS, or take UnoCSS: `as-page-*`, `as-fpill*`, `c8-progress*`, all classes of Vunor and utilities of UnoCSS (`c8-filled`, `px-$m`), icons that our components do not show.
