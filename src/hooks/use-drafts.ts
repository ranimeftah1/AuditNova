import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "clean" | "saving" | "saved" | "failed";

/** Saves still on their way, from any page: a page that reads waits for them first. */
const onTheWay = new Set<Promise<unknown>>();
export const draftsSettled = () => Promise.allSettled([...onTheWay]);

const TYPING_PAUSE_MS = 900;
const RETRY_MS = 6_000;

/**
 * Saves on its own shortly after the last change, one thing at a time. A failed
 * save is kept and tried again, and leaving the page sends what is still waiting.
 */
export function useDrafts<Key extends string>(
  save: (key: Key, value: unknown) => Promise<unknown>,
) {
  const waiting = useRef(new Map<Key, unknown>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef(false);
  const mounted = useRef(true);
  const saveRef = useRef(save);
  saveRef.current = save;
  const [state, setState] = useState<SaveState>("clean");

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (running.current || !waiting.current.size) return;
    running.current = true;
    let failed = false;
    for (const [key, value] of waiting.current) {
      waiting.current.delete(key);
      const sent = saveRef.current(key, value);
      onTheWay.add(sent);
      try {
        await sent;
      } catch (e) {
        console.warn("[drafts] not saved yet:", e);
        // Unless something newer is already waiting under the same name.
        if (!waiting.current.has(key)) waiting.current.set(key, value);
        failed = true;
        break;
      } finally {
        onTheWay.delete(sent);
      }
    }
    running.current = false;
    if (!mounted.current) return;
    setState(failed ? "failed" : waiting.current.size ? "saving" : "saved");
    if (waiting.current.size) {
      timer.current = setTimeout(() => void flush(), failed ? RETRY_MS : 0);
    }
  }, []);

  const queue = useCallback(
    (key: Key, value: unknown) => {
      waiting.current.set(key, value);
      setState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), TYPING_PAUSE_MS);
    },
    [flush],
  );

  useEffect(() => {
    mounted.current = true;
    const warn = (e: BeforeUnloadEvent) => {
      if (waiting.current.size || running.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  return { queue, flush, state };
}
