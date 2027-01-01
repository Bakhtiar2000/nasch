import type { Middleware } from "@reduxjs/toolkit";
import { signedIn, signedOut, userLoaded } from "../store/auth-slice";
import type { SessionUser } from "../permissions";
import { forgetVisitor, linkVisitor } from "./client";

interface AuthView {
  auth: {
    accessToken: string | null;
    user: SessionUser | null;
    status: "loading" | "authenticated" | "anonymous";
  };
}

/**
 * Keeps the visitor id in step with who is signed in (D-114): a customer's
 * sign-in (or the silent one on a page load) links this browser to them; a
 * sign-out after being signed in starts a new visitor. Staff are never linked.
 */
export const visitorIdentity: Middleware<object, AuthView> =
  (api) => (next) => (action) => {
    const was = api.getState().auth.status;
    const result = next(action);
    if (typeof window === "undefined") return result;
    if (signedIn.match(action) || userLoaded.match(action)) {
      const { user, accessToken } = api.getState().auth;
      if (user?.role === "CUSTOMER" && accessToken)
        linkVisitor(user.id, accessToken);
    } else if (signedOut.match(action) && was === "authenticated") {
      forgetVisitor();
    }
    return result;
  };
