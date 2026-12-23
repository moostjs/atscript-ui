import { useEffect, useRef, useState, type ComponentType } from "react";

/**
 * A component of ours that is loaded when it is rendered first. `React.lazy` would keep a failure
 * and throw it at the page around the table; this one tells it, for the caller to close the
 * dialog, and asks for it again when it is rendered the next time.
 */
export function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>) {
  let loaded: ComponentType<P> | undefined;
  const now = () => loaded;
  const loadOnce = async () => (loaded ??= await load());
  function LazyPart({ onFailed, ...props }: P & { onFailed: (error: Error) => void }) {
    const [Part, setPart] = useState(now);
    const failed = useRef(onFailed);
    useEffect(() => {
      failed.current = onFailed;
    });
    useEffect(() => {
      if (Part) return undefined;
      let isGone = false;
      loadOnce().then(
        (component) => {
          if (!isGone) setPart(() => component);
        },
        (error: unknown) => {
          if (!isGone) failed.current(error instanceof Error ? error : new Error(String(error)));
        },
      );
      return () => {
        isGone = true;
      };
    }, [Part]);
    return Part ? <Part {...(props as unknown as P)} /> : null;
  }
  /** Loads it before it is needed. A failure is none yet. */
  LazyPart.preload = () => void loadOnce().catch(() => {});
  return LazyPart;
}
