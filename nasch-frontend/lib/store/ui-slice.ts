import { createSlice } from "@reduxjs/toolkit";

/** Storefront UI shared between islands (the header and a product page share one store). */
interface UiState {
  /** The basket drawer (components/cart/basket-drawer.tsx). */
  basketOpen: boolean;
}

const initialState: UiState = { basketOpen: false };

const slice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    basketOpened(state) {
      state.basketOpen = true;
    },
    basketClosed(state) {
      state.basketOpen = false;
    },
  },
});

export const { basketOpened, basketClosed } = slice.actions;
export default slice.reducer;
