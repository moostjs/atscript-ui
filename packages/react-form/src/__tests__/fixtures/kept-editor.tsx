import { type Client, type PatchOf, VersionMismatchError } from "@atscript/db-client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AsForm, createDefaultTypes, useAsForm, useAsFormDef, useAsFormState } from "../../index";
import { KeptOrder } from "./kept-order.as";
import { forget, keep, readKept } from "./kept-work";

// An edit page that keeps unfinished work, as docs/forms/keep-unfinished.md shows it.

const types = createDefaultTypes();

/** Without an `id` it makes a new order. */
export function KeptEditor(props: { id?: number; client: Client<typeof KeptOrder> }) {
  const { id, client } = props;
  const [row, setRow] = useState<KeptOrder>();
  useEffect(() => {
    if (id) void client.one(id).then((found) => found && setRow(found as KeptOrder));
  }, [client, id]);
  return id && !row ? <p>Loading</p> : <KeptForm {...props} row={row} />;
}

function KeptForm({
  id,
  client,
  row,
}: {
  id?: number;
  client: Client<typeof KeptOrder>;
  row: KeptOrder | undefined;
}) {
  const key = `order:${id ?? "new"}`;
  const [kept] = useState(() => readKept(key));
  const [notice, setNotice] = useState(kept ? "You go on where you stopped." : "");
  const { def, formData } = useAsFormDef(KeptOrder, {
    data: (kept?.data as KeptOrder | undefined) ?? row,
    mode: id ? "edit" : "create",
  });
  const form = useAsForm({ def, formData, trackChanges: true, onSubmit: save });
  const base = useRef<Partial<KeptOrder> | undefined>(row);

  const merge = useCallback(
    (fresh: KeptOrder) => {
      const { conflicts } = form.rebaseOnto(fresh);
      base.current = fresh;
      if (conflicts.length) setNotice(`Changed by somebody else too: ${conflicts.join(", ")}`);
    },
    [form],
  );
  useLayoutEffect(() => {
    base.current ??= kept?.base ?? form.getState().data;
    if (!kept) return;
    form.rebase(kept.base as KeptOrder);
    // What both have changed is known only now, when the form holds the kept data.
    // oxlint-disable-next-line react-hooks-js/set-state-in-effect
    if (row) merge(row);
  }, [form, kept, merge, row]);

  const store = useCallback(() => {
    const { isDirty, data } = form.getState();
    if (isDirty) keep(key, { base: base.current!, data });
    else forget(key);
  }, [form, key]);
  const data = useAsFormState((state) => state.data, form);
  useEffect(() => {
    const timer = setTimeout(store, 1000);
    return () => clearTimeout(timer);
  }, [data, store]);
  useEffect(() => store, [store]);

  async function save(order: KeptOrder) {
    if (!id) {
      await client.insert(order);
      form.rebase();
      store();
      return;
    }
    const patch = form.getPatch<PatchOf<typeof KeptOrder>>();
    const sent = form.getState().data;
    try {
      await client.update({ id, ...patch });
      form.rebase(sent);
      base.current = sent;
    } catch (error) {
      if (!(error instanceof VersionMismatchError)) throw error;
    }
    const fresh = await client.one(id);
    if (fresh) merge(fresh as KeptOrder);
    store();
  }

  return (
    <>
      <p className="notice">{notice}</p>
      <AsForm form={form} types={types} />
    </>
  );
}
