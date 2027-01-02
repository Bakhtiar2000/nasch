import { describe, expect, it } from "vitest";
import { freshMemory, type Memory } from "./memory";
import {
  BACK_OFF_GAP,
  BASKET_EVERY,
  COCO_DEFAULTS,
  LONG_AWAY,
  SIGN_IN_EVERY,
  SMALL_TALK_GAP,
  WELCOME_EVERY,
  dhakaToday,
  greetingLive,
  greetingTag,
  pickLine,
  type JourneyFacts,
  type PickInput,
} from "./pick";

const NOW = Date.UTC(2027, 0, 10, 6);
const DAY = 86_400_000;

const facts = (f: Partial<JourneyFacts> = {}): JourneyFacts => ({
  name: null,
  orders: 0,
  active: null,
  delivered: null,
  occasion: null,
  ...f,
});

function input(
  p: Partial<Omit<PickInput, "memory">> & { memory?: Partial<Memory> } = {},
): PickInput {
  const { memory, ...rest } = p;
  return {
    now: NOW,
    memory: {
      ...freshMemory(NOW - 60 * DAY),
      visits: 2,
      visitAt: NOW,
      lastSeen: NOW,
      prevSeen: NOW - DAY,
      ...memory,
    },
    facts: null,
    signedIn: false,
    basketItems: 0,
    config: COCO_DEFAULTS,
    popupThisVisit: false,
    today: "2027-01-10",
    hour: 14,
    ...rest,
  };
}

const stage = (i: PickInput) => pickLine(i)?.stage ?? null;
/** A frequent guest who was asked to sign in yesterday: that waits a month. */
const asked = { signIn: NOW - DAY };

describe("Coco's greeting (D-117)", () => {
  describe("never a nag", () => {
    it("says nothing on a first visit", () => {
      expect(
        stage(input({ memory: { visits: 1, prevSeen: null } })),
      ).toBeNull();
    });

    it("says one line a visit", () => {
      expect(stage(input({ memory: { visits: 3, saidVisit: 3 } }))).toBeNull();
    });

    it("stays quiet for a month once hushed, even about an order", () => {
      const order = facts({ active: { number: "N1", stage: "onTheWay" } });
      expect(
        stage(input({ facts: order, memory: { hushUntil: NOW + 1 } })),
      ).toBeNull();
      expect(stage(input({ facts: order, memory: { hushUntil: NOW } }))).toBe(
        "onTheWay",
      );
    });

    it("never talks over the welcome pop-up", () => {
      expect(stage(input({ popupThisVisit: true }))).toBeNull();
    });

    it("waits 12 hours between lines of small talk", () => {
      const m = { visits: 5, saidVisit: 4, said: asked };
      expect(
        stage(input({ memory: { ...m, saidAt: NOW - SMALL_TALK_GAP + 1 } })),
      ).toBeNull();
      expect(
        stage(input({ memory: { ...m, saidAt: NOW - SMALL_TALK_GAP } })),
      ).toBe("buddy");
    });

    it("backs off to a week after three unused buttons in a row", () => {
      const m = { visits: 5, saidVisit: 4, ignored: 3, said: asked };
      expect(
        stage(input({ memory: { ...m, saidAt: NOW - 2 * DAY } })),
      ).toBeNull();
      expect(
        stage(input({ memory: { ...m, saidAt: NOW - BACK_OFF_GAP } })),
      ).toBe("buddy");
    });

    it("lets news through the small-talk gap, but says each piece once", () => {
      const order = facts({ active: { number: "N1", stage: "preparing" } });
      const m = { visits: 5, saidVisit: 4, saidAt: NOW - 1000 };
      expect(stage(input({ facts: order, memory: m }))).toBe("preparing");
      expect(
        stage(
          input({
            facts: order,
            memory: { ...m, said: { "order:N1:preparing": NOW - DAY } },
          }),
        ),
      ).toBeNull();
    });
  });

  describe("orders", () => {
    it("tells where an order is, with a link to it", () => {
      const p = pickLine(
        input({
          facts: facts({ active: { number: "N-7", stage: "onTheWay" } }),
        }),
      );
      expect(p).toMatchObject({
        stage: "onTheWay",
        key: "order:N-7:onTheWay",
        action: { href: "/order/N-7" },
      });
      expect(p?.text).toContain("🚚");
    });

    it("greets a signed-in customer by name, never a guest", () => {
      const f = facts({
        name: "Ayesha",
        active: { number: "N1", stage: "onTheWay" },
      });
      expect(pickLine(input({ facts: f, signedIn: true }))?.text).toContain(
        "Ayesha",
      );
      expect(
        pickLine(input({ facts: f, signedIn: false }))?.text,
      ).not.toContain("Ayesha");
    });

    it("asks how it was, with a review link for an account", () => {
      const p = pickLine(
        input({
          signedIn: true,
          facts: facts({ delivered: { number: "N2", review: "truffles" } }),
        }),
      );
      expect(p).toMatchObject({
        stage: "delivered",
        action: { href: "/product/truffles#reviews" },
      });
      const guest = pickLine(
        input({ facts: facts({ delivered: { number: "N2", review: null } }) }),
      );
      expect(guest).toMatchObject({ stage: "delivered", action: null });
    });

    it("keeps quiet about orders when the console says so", () => {
      const f = facts({ active: { number: "N1", stage: "placed" } });
      expect(
        stage(
          input({
            facts: f,
            config: { ...COCO_DEFAULTS, orderUpdates: false },
          }),
        ),
      ).toBe("intro");
    });
  });

  it("mentions a saved occasion to its signed-in owner only", () => {
    const f = facts({
      occasion: { key: "o1:2027", label: "Mum's birthday", days: 3 },
    });
    const p = pickLine(input({ facts: f, signedIn: true }));
    expect(p).toMatchObject({ stage: "occasion", key: "occasion:o1:2027" });
    expect(p?.text).toBe(
      "Mum's birthday is in 3 days 🎂 Shall we pick a treat?",
    );
    expect(stage(input({ facts: f, signedIn: false }))).toBe("intro");
  });

  it("knows the Dhaka day, which starts at 18:00 UTC", () => {
    expect(dhakaToday(Date.UTC(2027, 0, 9, 17, 59))).toBe("2027-01-09");
    expect(dhakaToday(Date.UTC(2027, 0, 9, 18, 0))).toBe("2027-01-10");
  });

  describe("the festival greeting", () => {
    const greeting = {
      text: "Eid Mubarak! 🌙",
      from: "2027-01-09",
      to: "2027-01-11",
    };
    const config = { ...COCO_DEFAULTS, greeting };

    it("is live between its days, both included", () => {
      expect(greetingLive(greeting, "2027-01-09")).toBe(true);
      expect(greetingLive(greeting, "2027-01-11")).toBe(true);
      expect(greetingLive(greeting, "2027-01-12")).toBe(false);
      expect(greetingLive({ ...greeting, from: "" }, "2027-01-10")).toBe(false);
      expect(
        greetingLive({ ...greeting, from: "2027-01-12" }, "2027-01-12"),
      ).toBe(false);
    });

    it("is said once, even on a first visit, and again when the text changes", () => {
      const first = pickLine(
        input({ config, memory: { visits: 1, prevSeen: null } }),
      );
      expect(first).toMatchObject({
        stage: "festival",
        text: "Eid Mubarak! 🌙",
      });
      const said = { [first!.key]: NOW - DAY };
      expect(
        stage(input({ config, memory: { visits: 1, prevSeen: null, said } })),
      ).toBeNull();
      expect(greetingTag({ ...greeting, text: "Shubho Noboborsho!" })).not.toBe(
        greetingTag(greeting),
      );
    });
  });

  describe("welcomes", () => {
    it("knows a regular, a customer and a first-timer", () => {
      expect(
        stage(
          input({ signedIn: true, facts: facts({ name: "A", orders: 3 }) }),
        ),
      ).toBe("regular");
      expect(
        stage(
          input({ signedIn: true, facts: facts({ name: "A", orders: 1 }) }),
        ),
      ).toBe("customer");
      expect(
        stage(input({ signedIn: true, facts: facts({ name: "A" }) })),
      ).toBe("firstTreat");
      // A guest who ordered from this browser: welcomed, without a name.
      const guest = pickLine(input({ facts: facts({ orders: 1 }) }));
      expect(guest?.stage).toBe("customer");
    });

    it("welcomes at most every three days, whichever welcome it is", () => {
      const m = {
        visits: 6,
        said: { ...asked, welcome: NOW - WELCOME_EVERY + 1 },
      };
      expect(stage(input({ memory: m }))).toBeNull();
      expect(
        stage(
          input({
            memory: { ...m, said: { ...asked, welcome: NOW - WELCOME_EVERY } },
          }),
        ),
      ).toBe("buddy");
    });

    it("introduces himself on the second visit, once", () => {
      expect(stage(input())).toBe("intro");
      expect(
        stage(input({ memory: { said: { intro: NOW - 30 * DAY } } })),
      ).toBeNull();
    });

    it("notices a long absence", () => {
      expect(
        stage(input({ memory: { visits: 4, prevSeen: NOW - LONG_AWAY } })),
      ).toBe("longAway");
    });

    it("greets by the time of day in turn, never the same line twice running", () => {
      const m = { visits: 4, turn: { buddy: 1 }, said: asked };
      expect(pickLine(input({ memory: m, hour: 8 }))?.text).toBe(
        "Morning, buddy! Treat o'clock? ☀️",
      );
      expect(pickLine(input({ memory: m, hour: 20 }))?.text).toBe(
        "Evening, buddy! Something sweet? 🌙",
      );
      const again = pickLine(
        input({
          memory: { ...m, lastLine: "Morning, buddy! Treat o'clock? ☀️" },
          hour: 8,
        }),
      );
      expect(again?.text).toBe("Buddy! You came back 🤎");
      expect(again?.next).toBe(3);
    });

    it("can be switched off", () => {
      expect(
        stage(input({ config: { ...COCO_DEFAULTS, welcomeBack: false } })),
      ).toBeNull();
    });
  });

  describe("the basket", () => {
    const m = { visits: 3, leftBasket: true };

    it("mentions one left from last time, at most weekly", () => {
      expect(pickLine(input({ memory: m, basketItems: 2 }))).toMatchObject({
        stage: "basket",
        action: { href: "/cart" },
      });
      expect(
        stage(
          input({
            memory: { ...m, said: { basket: NOW - BASKET_EVERY + 1 } },
            basketItems: 2,
          }),
        ),
      ).toBe("buddy");
    });

    it("not when it is empty now, or was filled only this visit", () => {
      expect(stage(input({ memory: m, basketItems: 0 }))).toBe("buddy");
      expect(
        stage(input({ memory: { ...m, leftBasket: false }, basketItems: 2 })),
      ).toBe("buddy");
    });
  });

  describe("signing in", () => {
    const m = { visits: 4, said: { welcome: NOW - DAY } };

    it("is suggested to a regular guest, monthly", () => {
      expect(stage(input({ memory: m }))).toBe("signIn");
      expect(
        stage(
          input({
            memory: {
              ...m,
              said: { ...m.said, signIn: NOW - SIGN_IN_EVERY + 1 },
            },
          }),
        ),
      ).toBeNull();
    });

    it("never to someone signed in, or a newcomer", () => {
      expect(stage(input({ memory: m, signedIn: true }))).toBeNull();
      expect(stage(input({ memory: { ...m, visits: 3 } }))).toBeNull();
    });
  });
});
