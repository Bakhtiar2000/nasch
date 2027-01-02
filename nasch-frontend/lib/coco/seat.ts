/**
 * Coco's greeting and the home-page guide, in step (D-117). They are separate
 * islands on the page, so they share this: the guide says whether Coco is on
 * his seat by the logo; the greeting holds him there while it might speak.
 */
const state = { seated: false, held: false };

export const cocoSeated = () => state.seated;
export const cocoHeld = () => state.held;
export function setSeated(on: boolean) {
  state.seated = on;
}
export function holdCoco(on: boolean) {
  state.held = on;
}
