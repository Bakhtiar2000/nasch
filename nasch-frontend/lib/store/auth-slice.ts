import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { SessionUser } from "../permissions";

/** `loading` until the first silent refresh settles — never flash a signed-out UI. */
export type SessionStatus = "loading" | "authenticated" | "anonymous";

interface AuthState {
  accessToken: string | null;
  user: SessionUser | null;
  status: SessionStatus;
}

const initialState: AuthState = {
  accessToken: null,
  user: null,
  status: "loading",
};

const slice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    tokenRefreshed(state, a: PayloadAction<string>) {
      state.accessToken = a.payload;
    },
    signedIn(
      state,
      a: PayloadAction<{ accessToken: string; user: SessionUser }>,
    ) {
      state.accessToken = a.payload.accessToken;
      state.user = a.payload.user;
      state.status = "authenticated";
    },
    userLoaded(state, a: PayloadAction<SessionUser>) {
      state.user = a.payload;
      state.status = "authenticated";
    },
    signedOut(state) {
      state.accessToken = null;
      state.user = null;
      state.status = "anonymous";
    },
  },
});

export const { tokenRefreshed, signedIn, userLoaded, signedOut } =
  slice.actions;
export default slice.reducer;
