import { configureStore } from "@reduxjs/toolkit";
import { visitorIdentity } from "../analytics/identity";
import auth from "./auth-slice";
import { baseApi } from "./base-api";
import ui from "./ui-slice";

export const makeStore = () =>
  configureStore({
    reducer: { auth, ui, [baseApi.reducerPath]: baseApi.reducer },
    middleware: (gdm) => gdm().concat(baseApi.middleware, visitorIdentity),
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
