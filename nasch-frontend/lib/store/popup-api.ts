import type { AdminPopup } from "@/lib/admin/popup";
import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

/** The welcome pop-ups (D-75), Content → Welcome pop-up. */
export const popupApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    popups: b.query<AdminPopup[], void>({
      query: () => "/admin/popups",
      transformResponse: cast<AdminPopup[]>(),
      providesTags: ["Popups"],
    }),
    savePopup: b.mutation<
      AdminPopup,
      { id?: string; body: Record<string, unknown> }
    >({
      query: ({ id, body }) => ({
        url: id ? `/admin/popups/${id}` : "/admin/popups",
        method: id ? "PUT" : "POST",
        body,
      }),
      transformResponse: cast<AdminPopup>(),
      invalidatesTags: ["Popups"],
    }),
    deletePopup: b.mutation<{ id: string }, string>({
      query: (id) => ({ url: `/admin/popups/${id}`, method: "DELETE" }),
      transformResponse: cast<{ id: string }>(),
      invalidatesTags: ["Popups"],
    }),
  }),
});

export const { usePopupsQuery, useSavePopupMutation, useDeletePopupMutation } =
  popupApi;
