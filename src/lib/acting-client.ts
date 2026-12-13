import { useSyncExternalStore } from "react";

/**
 * The client company an accountant is currently working on, kept in the
 * browser. Tax pages pass its id as `ownerId`; the server checks the access
 * again on every call, so this is only a choice of view, never a permission.
 */
export type ActingClient = { id: string; name: string } | null;

const KEY = "auditnova_acting_client";
const listeners = new Set<() => void>();
let cache: ActingClient | undefined;

function read(): ActingClient {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ActingClient) : null;
  } catch {
    return null;
  }
}

export function getActingClient(): ActingClient {
  if (typeof window === "undefined") return null;
  if (cache === undefined) cache = read();
  return cache;
}

export function setActingClient(value: ActingClient) {
  cache = value;
  try {
    if (value) window.localStorage.setItem(KEY, JSON.stringify(value));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the choice lasts for this page only.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useActingClient(): ActingClient {
  return useSyncExternalStore(subscribe, getActingClient, () => null);
}

/** `{ ownerId }` for server calls: the client being worked on, or nothing (my own file). */
export function useOwnerArg(): { ownerId?: string } {
  const acting = useActingClient();
  return acting ? { ownerId: acting.id } : {};
}
