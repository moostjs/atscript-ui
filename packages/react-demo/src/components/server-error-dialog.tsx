import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { on500 } from "@atscript/vue-demo/src/client/api/error-bus";

type ServerError = Parameters<Parameters<typeof on500.on>[0]>[0];

/** A request the server failed at, to send once more. */
export function ServerErrorDialog() {
  const [pending, setPending] = useState<ServerError | null>(null);
  const [retrying, setRetrying] = useState(false);
  useEffect(() => on500.on(setPending), []);
  async function retry() {
    setRetrying(true);
    try {
      if ((await pending?.retry())?.ok) setPending(null);
    } finally {
      setRetrying(false);
    }
  }
  return (
    <Dialog.Root open={pending !== null} onOpenChange={(open) => open || setPending(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-neutral-900 p-6 rounded shadow-popup min-w-[360px] z-50"
        >
          <Dialog.Title className="text-lg font-semibold mb-2">Server error</Dialog.Title>
          <p className="opacity-80 mb-4">{pending?.message ?? "Something went wrong."}</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="px-3 py-1.5 rounded border-1"
              disabled={retrying}
              onClick={() => setPending(null)}
            >
              Dismiss
            </button>
            <button
              type="button"
              className="px-3 py-1.5 rounded bg-black text-white"
              disabled={retrying}
              onClick={() => void retry()}
            >
              {retrying ? "Retrying…" : "Retry"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
