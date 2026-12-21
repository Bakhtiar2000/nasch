import { configureStore } from "@reduxjs/toolkit";
import auth from "./auth-slice";
import { baseApi } from "./base-api";

export const makeStore = () =>
  configureStore({
    reducer: { auth, [baseApi.reducerPath]: baseApi.reducer },
    middleware: (gdm) => gdm().concat(baseApi.middleware),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
