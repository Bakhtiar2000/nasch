"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { readUrlState, urlStateHref, type UrlState } from "./url-state";

/**
 * A list's state kept in the address (`lib/url-state.ts`). Pass `defaults`
 * from a module constant: its keys are the parameters this list owns.
 * Updates replace the history entry, so Back still leaves the page. `update`
 * always merges into the newest state, so a delayed call (a search box that
 * waits for typing to stop) never undoes a filter changed in the meantime.
 */
export function useUrlState<T extends UrlState>(
  defaults: T,
): [T, (patch: Partial<T>) => void] {
  const params = useSearchParams();
  const query = params.toString();
  const [seen, setSeen] = useState(query);
  const [state, setState] = useState(() => readUrlState(params, defaults));
  // The address changed from outside (a link, Back inside the tab): follow it.
  if (query !== seen) {
    setSeen(query);
    setState(readUrlState(params, defaults));
  }
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const update = (patch: Partial<T>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    const href = urlStateHref(window.location, next, defaults);
    setState(next);
    setSeen(new URL(href, window.location.origin).searchParams.toString());
    window.history.replaceState(window.history.state, "", href);
  };
  return [state, update];
}

/**
 * A function that runs `fn` once calls have stopped for `ms`: for search
 * boxes that filter as you type. The pending call is dropped on unmount.
 */
export function useDebouncedCallback<A extends unknown[]>(
  fn: (...args: A) => void,
  ms = 300,
): (...args: A) => void {
  const timer = useRef<number | undefined>(undefined);
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  }, [fn]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (...args: A) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saved.current(...args), ms);
  };
}
