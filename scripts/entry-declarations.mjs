import { resolve } from "node:path";

/**
 * `inputOptions` of `pack`, for each package with several entries: every entry gets a declarations
 * file of its own.
 *
 * The bundler resolves all entries at the same time. If another module imports one before its turn,
 * that entry begins as a plain module. The plugin for the declarations asks "is it an entry?" at that
 * moment and leaves its file out, now and then and without an error. Which files are entries is known
 * from the start, so it gets the answer from there.
 *
 * To be removed once `rolldown-plugin-dts` goes by the input itself.
 */
export function entryDeclarations(options, format, { cjsDts }) {
  // The other passes write no declarations, or have them as their only entries.
  if (format !== "es" || cjsDts) return;
  const plugin = options.plugins
    .flat(Infinity)
    .find((one) => one?.name === "rolldown-plugin-dts:generate");
  if (!plugin?.transform?.handler) {
    throw new Error("scripts/entry-declarations.mjs: the plugin for the declarations has changed");
  }
  const entries = new Set(
    Object.values(options.input).map((path) => resolve(options.cwd ?? process.cwd(), path)),
  );
  const { handler } = plugin.transform;
  plugin.transform.handler = function (...args) {
    const context = {
      emitFile: (file) => this.emitFile(file),
      getModuleInfo: (id) => ({ isEntry: entries.has(id) }),
    };
    return handler.apply(context, args);
  };
}
