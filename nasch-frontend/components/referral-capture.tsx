"use client";

import { useEffect } from "react";
import {
  REFERRAL_KEY,
  referralFromSearch,
  referralRecord,
  withoutReferral,
} from "@/lib/referral";

/**
 * Keeps a referral code from a shared link (`?ref=…`, D-105) for the
 * checkout, then takes it out of the address so it is not passed on.
 */
export function ReferralCapture() {
  useEffect(() => {
    const code = referralFromSearch(window.location.search);
    if (!code) return;
    try {
      localStorage.setItem(REFERRAL_KEY, referralRecord(code, Date.now()));
    } catch {
      return;
    }
    const { pathname, hash, search } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}${withoutReferral(search)}${hash}`,
    );
  }, []);
  return null;
}
