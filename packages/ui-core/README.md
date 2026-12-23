<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/ui-core

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Reactive state and behaviour shared by the atscript-ui framework packages.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. It is installed with the packages that use it, such as [`@atscript/vue-form`](../vue-form) and [`@atscript/react-form`](../react-form): apps import from those.

The state is built on the reactivity of [Vue](https://vuejs.org), so `vue` is a peer dependency. In a Vue app it is the app's own copy: with a second one, changes would not reach the app's views.

## License

MIT © Artem Maltsev
