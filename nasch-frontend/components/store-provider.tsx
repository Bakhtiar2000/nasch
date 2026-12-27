"use client";

import { Suspense, useEffect, useState } from "react";
import { Provider } from "react-redux";
import { makeStore, type AppStore } from "@/lib/store/store";
import { signedIn, signedOut } from "@/lib/store/auth-slice";
import { authApi } from "@/lib/store/auth-api";

/** Restores the session once: refresh cookie → access token → /users/me. */
function SessionBootstrap({ store }: { store: AppStore }) {
  useEffect(() => {
    if (bootstrapped) return;
    bootstrapped = true;
    let live = true;
    (async () => {
      try {
        const res = await fetch("/backend/auth/refresh", {
          method: "POST",
          credentials: "include",
        });
        if (!res.ok) throw new Error(String(res.status));
        const token = (
          (await res.json()) as { data?: { accessToken?: string } }
        ).data?.accessToken;
        if (!token) throw new Error("no token");
        store.dispatch({ type: "auth/tokenRefreshed", payload: token });
        const me = await store
          .dispatch(authApi.endpoints.me.initiate())
          .unwrap();
        if (live) store.dispatch(signedIn({ accessToken: token, user: me }));
      } catch {
        if (live) store.dispatch(signedOut());
      }
    })();
    return () => {
      live = false;
      // Strict Mode re-runs effects: let the second run restore the session.
      bootstrapped = false;
    };
  }, [store]);
  return null;
}

/** One store per browser tab, shared by every island; a fresh one per server render. */
let browserStore: AppStore | undefined;
const getStore = () =>
  typeof window === "undefined" ? makeStore() : (browserStore ??= makeStore());

let bootstrapped = false;

/**
 * What the server rendered with: a store fresh from makeStore (session still
 * "loading", nothing fetched). Islands hydrate against this, not the live
 * tab store — an island that hydrates after the session is restored would
 * otherwise render "signed out" over the server's "loading" and fail to
 * hydrate. React re-renders with the live state straight after.
 */
let initialState: ReturnType<AppStore["getState"]> | undefined;
const getInitialState = () => (initialState ??= makeStore().getState());

function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(getStore);
  const [serverState] = useState(getInitialState);
  return (
    <Provider store={store} serverState={serverState}>
      <SessionBootstrap store={store} />
      {children}
    </Provider>
  );
}

/**
 * Redux creates its store with Math.random(), which Next refuses in the
 * prerendered shell (cacheComponents). So the store lives only in these
 * dynamic islands — header, forms, console — never around server content.
 */
export function WithStore({
  children,
  fallback = null,
}: {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <StoreProvider>{children}</StoreProvider>
    </Suspense>
  );
}
