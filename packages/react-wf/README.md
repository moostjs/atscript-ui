<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/react-wf

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Workflow forms for React 19: shows the form of each step that a [`@atscript/moost-wf`](../moost-wf) server sends, posts the answer, and goes on until the workflow ends.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. The steps are rendered by [`@atscript/react-form`](../react-form).

## What it provides

- `<AsWfForm>` runs a workflow: the steps, the wait, a failure with a retry, and the finish screen
- `<AsWfFinish>`, the finish screen with its redirects and buttons, and `render…` props to replace any of these parts
- Hooks for a workflow with markup of your own: `useWfForm`, `useWfFinish`, `useWfFocus`, with `<AsWfRoot>`

## Install

```sh
pnpm add @atscript/react-wf @atscript/react-form @atscript/ui-styles @atscript/db-client @atscript/typescript
```

Peer requirements: `react@^19`, `react-dom@^19`, `@atscript/react-form` with its own peers, `@atscript/typescript`.

## Use

```tsx
import "@atscript/ui-styles/css/wf";
import { createDefaultTypes } from "@atscript/react-form";
import { AsWfForm } from "@atscript/react-wf";

const types = createDefaultTypes();

export function Login({ onDone }: { onDone: () => void }) {
  return <AsWfForm path="/api/wf" name="auth/login" types={types} onFinished={onDone} />;
}
```

`path` is the endpoint of the workflows, `name` the one to start. `navigate` takes your router's function for redirects to a path (`/home`); the browser loads a full address.

The styles build on a CSS reset, such as `@unocss/reset/tailwind.css`. An app with UnoCSS uses the preset of [`@atscript/ui-styles`](../ui-styles) in place of the CSS file.

## License

MIT © Artem Maltsev
