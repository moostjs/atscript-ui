import { AsPresetPicker, AsTable, AsTableRoot } from "@atscript/react-table";
import { components, types } from "../tables/cell-types";
import { useMe } from "../api/me";

const preset = { url: "/api/db/_presets", tableKey: "preset-twins" };

/** Two tables with the same presets: what is saved in one is in the menu of the other at once. */
export default function Page() {
  const loaded = useMe() !== undefined;
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-$l flex flex-col gap-$l">
        <div>
          <div className="as-page-eyebrow">atscript-ui demo</div>
          <h1 className="as-page-title">Preset twins</h1>
        </div>
        {loaded &&
          ["left", "right"].map((side) => (
            <section
              key={side}
              data-testid={`twin-${side}`}
              className="flex flex-col gap-$s h-[24em] min-h-0"
            >
              <AsTableRoot
                url="/api/db/tables/orders"
                types={types}
                components={components}
                limit={5}
                preset={preset}
              >
                <AsPresetPicker />
                <AsTable className="flex-1 min-h-0" />
              </AsTableRoot>
            </section>
          ))}
      </div>
    </div>
  );
}
