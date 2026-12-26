<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/vue-wf

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Vue 3 client for the atscript-ui workflow form — HTTP round-trip loop driven by metadata exchanged with a [`@atscript/moost-wf`](../moost-wf) server.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo.

## What it provides

- `<AsWfForm>` — single component that drives the full workflow: posts current state, renders the next step's form, validates with the schema returned by the server, and resumes after pauses
- Props for the requests (`fetch`, `fetchOptions`, how the token travels), slots for the parts around the form and for errors, and `useWfForm()` for markup of your own
- Built on [`@atscript/vue-form`](../vue-form): the same fields, types map and grid
- The finish screen `<AsWfFinish>`, with `wf.finish.*` slots, the prop `navigate`, and the events `@dismiss` and `@action`. See [Finish Screens](https://ui.atscript.dev/workflows/finish-screens).

## Install

```sh
pnpm add @atscript/vue-wf
```

Peer requirements: `vue@^3`, `@atscript/vue-form` with its own peers, `@atscript/typescript`.

## License

MIT © Artem Maltsev
