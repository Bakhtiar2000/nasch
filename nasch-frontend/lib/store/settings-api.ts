import { baseApi, unwrap } from "./base-api";

const cast = <T>() => unwrap as (r: unknown) => T;

export type SettingValue = number | boolean | string;

/** One operational knob, as `GET /settings` describes it (registry-driven). */
export interface AdminSetting {
  key: string;
  type: "number" | "boolean" | "text";
  label: string;
  description: string;
  isPublic: boolean;
  unit?: string;
  integer?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  /** A text setting that must be an https address, an international number or opening hours (D-87). */
  format?: "url" | "digits" | "hours" | "date";
  value: SettingValue;
  defaultValue: SettingValue;
  source: "default" | "saved";
  enabledOnServer: boolean;
}

export interface AbandonedReport {
  enabled: boolean;
  rule: {
    firstAfterHours: number;
    repeatAfterHours: number;
    maxReminders: number;
    stopAfterDays: number;
  };
  last30Days: {
    remindersSent: number;
    basketsReminded: number;
    basketsRecovered: number;
  };
  rows: {
    cartId: string;
    /** A guest's basket (D-114): listed, never reminded. */
    guest: boolean;
    customer: { id: string; name: string } | null;
    /** A guest known only by an order placed from the same browser. */
    guestContact: { name: string; phone: string } | null;
    lastActivityAt: string;
    items: number;
    remindersSent: number;
    lastReminderAt: string | null;
  }[];
  meta: {
    pageNumber: number;
    pageSize: number;
    totalPages: number;
    totalCount: number;
  };
}

export const settingsApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    adminSettings: b.query<AdminSetting[], void>({
      query: () => "/settings",
      transformResponse: cast<AdminSetting[]>(),
      providesTags: ["Settings"],
    }),
    /** `null` puts a setting back to its default. */
    saveSettings: b.mutation<
      AdminSetting[],
      Record<string, SettingValue | null>
    >({
      query: (values) => ({
        url: "/settings",
        method: "PATCH",
        body: { values },
      }),
      transformResponse: cast<AdminSetting[]>(),
      invalidatesTags: ["Settings"],
    }),
    abandonedCarts: b.query<AbandonedReport, number>({
      query: (pageNumber) => ({
        url: "/admin/abandoned-carts",
        params: { pageNumber },
      }),
      transformResponse: (r: {
        data: Omit<AbandonedReport, "meta">;
        meta: AbandonedReport["meta"];
      }) => ({ ...r.data, meta: r.meta }),
      providesTags: ["Settings"],
    }),
  }),
});

export const {
  useAdminSettingsQuery,
  useSaveSettingsMutation,
  useAbandonedCartsQuery,
} = settingsApi;
