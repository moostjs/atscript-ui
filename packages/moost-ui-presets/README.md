<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/moost-ui-presets

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Moost controller + `.as` schema that store the presets (saved views) of [`@atscript/vue-table`](../vue-table) and [`@atscript/react-table`](../react-table) on the server.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo.

## What it provides

- `AsPresetsController`, a Moost controller to extend: you tell it who is signed in, it reads, saves and deletes the views of this user, and those that others have published
- The `.as` schema and DB record for preset storage, backed by [`@atscript/moost-db`](https://github.com/moostjs/atscript-db)
- Wire-compatible with the preset payload that [`@atscript/ui-table`](../ui-table) serializes

## Install

```sh
pnpm add @atscript/moost-ui-presets
```

Peer requirements: `moost`, `@moostjs/event-http`, `@atscript/core`, `@atscript/typescript`, `@atscript/db`, `@atscript/moost-db`, `@atscript/ui-table`, `@uniqu/core`.

## License

MIT © Artem Maltsev
