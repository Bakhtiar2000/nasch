import { POPUP_SEEN_KEY, readSeen } from "@/lib/popup";
import { COCO_KEY, noteVisit, readMemory, type Memory } from "./memory";

/**
 * Coco's memory in this browser (D-117): read, changed and written back in
 * one go. Without storage (private mode) he remembers nothing, and so stays
 * as quiet as he is with a newcomer.
 */
export function updateMemory(change: (m: Memory) => Memory): Memory | null {
  try {
    const now = Date.now();
    const m = change(
      noteVisit(readMemory(localStorage.getItem(COCO_KEY)), now),
    );
    localStorage.setItem(COCO_KEY, JSON.stringify(m));
    return m;
  } catch {
    return null;
  }
}

/** Signed out: the next person at this computer is a stranger to him. */
export function forgetCoco() {
  try {
    localStorage.removeItem(COCO_KEY);
  } catch {
    /* nothing stored */
  }
}

/** Whether the welcome pop-up (D-75) showed during the visit that began at `since`. */
export function popupSince(since: number): boolean {
  try {
    const seen = readSeen(localStorage.getItem(POPUP_SEEN_KEY));
    return !!seen && seen.at >= since;
  } catch {
    return false;
  }
}

/** The welcome pop-up opens: Coco makes way (welcome-popup.tsx sends it). */
export const POPUP_OPENED = "nasch:popup-opened";
