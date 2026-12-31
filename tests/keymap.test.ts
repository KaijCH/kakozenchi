import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  bindingProblem,
  comboFromEvent,
  DEFAULT_KEYMAP,
  effectiveBindings,
  normalizeCombo,
  resolveKeymap,
  sharedWith,
  typesText,
  type KeyEventLike,
} from "../src/core/keymap";
import { actionInfo } from "../src/options/actionInfo";
import { browserFor } from "../src/ui/browser";

const ev = (key: string, mods: Partial<KeyEventLike> = {}, code = ""): KeyEventLike => ({
  key,
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods,
});

describe("normalizeCombo", () => {
  it("orders modifiers and capitalizes keys", () => {
    expect(normalizeCombo("shift+ctrl+k")).toBe("Ctrl+Shift+K");
    expect(normalizeCombo("Alt+Shift+F")).toBe("Alt+Shift+F");
    expect(normalizeCombo("control + j")).toBe("Ctrl+J");
  });

  it("understands named keys and aliases", () => {
    expect(normalizeCombo("esc")).toBe("Escape");
    expect(normalizeCombo("arrowdown")).toBe("ArrowDown");
    expect(normalizeCombo("ctrl+enter")).toBe("Ctrl+Enter");
    expect(normalizeCombo("f5")).toBe("F5");
    expect(normalizeCombo("Ctrl+Space")).toBe("Ctrl+Space");
    expect(normalizeCombo("Ctrl+ ")).toBe("Ctrl+Space");
    expect(normalizeCombo("ctrl + ")).toBe("Ctrl+Space");
  });

  it("handles the + key itself", () => {
    expect(normalizeCombo("Ctrl++")).toBe("Ctrl++");
    expect(normalizeCombo("+")).toBe("+");
    // A space after the + key is padding, not the Space key.
    expect(normalizeCombo("Ctrl++ ")).toBe("Ctrl++");
    expect(normalizeCombo("+ ")).toBe("+");
    expect(normalizeCombo(" + ")).toBe("+");
  });

  it("drops Shift from printable symbols, where it is already implied, but keeps it on digits", () => {
    expect(normalizeCombo("Shift+?")).toBe("?");
    expect(normalizeCombo("Ctrl+Shift+?")).toBe("Ctrl+?");
    expect(normalizeCombo("/")).toBe("/");
    expect(normalizeCombo("Ctrl+1")).toBe("Ctrl+1");
    expect(normalizeCombo("ctrl+shift+1")).toBe("Ctrl+Shift+1");
    expect(normalizeCombo("alt+shift+0")).toBe("Alt+Shift+0");
  });

  it("rejects invalid combos", () => {
    expect(normalizeCombo("")).toBeNull();
    expect(normalizeCombo("   ")).toBeNull();
    expect(normalizeCombo("Hyper+K")).toBeNull();
    expect(normalizeCombo("Ctrl+NotAKey")).toBeNull();
    expect(normalizeCombo("Ctrl+")).toBeNull();
    expect(normalizeCombo("Ctrl+  ")).toBeNull();
  });
});

describe("comboFromEvent", () => {
  it("ignores bare modifier presses", () => {
    expect(comboFromEvent(ev("Shift", { shiftKey: true }))).toBeNull();
    expect(comboFromEvent(ev("Control", { ctrlKey: true }))).toBeNull();
  });

  it("builds normalized combos", () => {
    expect(comboFromEvent(ev("ArrowDown"))).toBe("ArrowDown");
    expect(comboFromEvent(ev("Enter", { ctrlKey: true }))).toBe("Ctrl+Enter");
    expect(comboFromEvent(ev("K", { ctrlKey: true, shiftKey: true }, "KeyK"))).toBe("Ctrl+Shift+K");
    expect(comboFromEvent(ev("?", { shiftKey: true }, "Slash"))).toBe("?");
    expect(comboFromEvent(ev(" ", {}, "Space"))).toBe("Space");
  });

  it("uses the physical key with Ctrl/Alt, so layouts don't matter, and keeps Shift on digits", () => {
    // On a Russian layout, Ctrl+J reports key "о" but code "KeyJ".
    expect(comboFromEvent(ev("о", { ctrlKey: true }, "KeyJ"))).toBe("Ctrl+J");
    expect(comboFromEvent(ev("1", { ctrlKey: true }, "Digit1"))).toBe("Ctrl+1");
    expect(comboFromEvent(ev("!", { ctrlKey: true, shiftKey: true }, "Digit1"))).toBe(
      "Ctrl+Shift+1",
    );
    expect(comboFromEvent(ev("@", { altKey: true, shiftKey: true }, "Digit2"))).toBe("Alt+Shift+2");
    // Without Ctrl/Alt/Meta, Shift+1 types "!" as a printable symbol.
    expect(comboFromEvent(ev("!", { shiftKey: true }, "Digit1"))).toBe("!");
  });

  it("matches what normalizeCombo produces for every default binding", () => {
    for (const combos of Object.values(DEFAULT_KEYMAP)) {
      for (const combo of combos) expect(normalizeCombo(combo)).toBe(combo);
    }
  });
});

describe("resolveKeymap", () => {
  it("maps each default combo to its actions, in ACTIONS order", () => {
    const map = resolveKeymap();
    expect(map.get("ArrowDown")).toEqual(["selection.next"]);
    expect(map.get("Escape")).toEqual(["query.clear"]);
  });

  it("lets an override replace an action's defaults", () => {
    const map = resolveKeymap({ "selection.next": ["ctrl+n"] });
    expect(map.get("Ctrl+N")).toEqual(["selection.next"]);
    expect(map.get("ArrowDown")).toBeUndefined();
  });

  it("ignores invalid combos and unknown actions", () => {
    const map = resolveKeymap({ "selection.next": ["Hyper+X"], "no.such": ["F1"] });
    expect(map.get("F1")).toBeUndefined();
    expect([...map.values()].flat()).not.toContain("selection.next");
  });

  it("has a default for every action except those that remove or close for good", () => {
    // A removed favorite can't be brought back from the panel, and closing duplicate
    // tabs closes many at once: the user chooses keys for them (docs/design.md §6.2).
    const noDefault = ["favorite.remove", "duplicates.closeInWindow", "duplicates.closeInAll"];
    for (const action of ACTIONS) {
      if (noDefault.includes(action)) expect(DEFAULT_KEYMAP[action]).toEqual([]);
      else expect(DEFAULT_KEYMAP[action].length).toBeGreaterThan(0);
    }
  });

  it("tries the duplicate-tab actions last when a key is shared", () => {
    expect(ACTIONS.slice(-2)).toEqual(["duplicates.closeInWindow", "duplicates.closeInAll"]);
  });
});

describe("settings page helpers", () => {
  it("has a label for every action", () => {
    const info = actionInfo(browserFor("edge"));
    for (const action of ACTIONS) expect(info[action].label).not.toBe("");
  });

  it("effectiveBindings applies overrides and cleans them", () => {
    const b = effectiveBindings({
      "selection.next": ["ctrl+n", "Ctrl+N", "Hyper+X"],
      "tab.close": [],
    });
    expect(b["selection.next"]).toEqual(["Ctrl+N"]);
    expect(b["tab.close"]).toEqual([]);
    expect(b["selection.prev"]).toEqual(DEFAULT_KEYMAP["selection.prev"]);
  });

  it("typesText spots keys that would type into the search box", () => {
    for (const combo of ["A", "Shift+A", "/", "?", "1", "Shift+1", "!", "Space", "+"])
      expect(typesText(combo)).toBe(true);
    for (const combo of [
      "Ctrl+A",
      "Alt+1",
      "Ctrl+Shift+1",
      "Ctrl++",
      "Enter",
      "ArrowDown",
      "F2",
      "Escape",
    ]) {
      expect(typesText(combo)).toBe(false);
    }
  });

  it("bindingProblem refuses typing keys, except for going back to the search box", () => {
    expect(bindingProblem("selection.next", "J")).toMatch(/types text/);
    expect(bindingProblem("selection.next", "Shift+1")).toMatch(/types text/);
    expect(bindingProblem("selection.next", "Ctrl+J")).toBeNull();
    expect(bindingProblem("duplicates.closeInWindow", "Ctrl+Shift+1")).toBeNull();
    expect(bindingProblem("query.focus", "/")).toBeNull();
    expect(bindingProblem("selection.next", "Hyper+X")).toMatch(/isn't a key/);
  });

  it("has no action that closes the side panel, and no shared keys by default", () => {
    expect(ACTIONS).not.toContain("ui.close");
    const b = effectiveBindings({});
    for (const action of ACTIONS) expect(sharedWith(b, action)).toEqual([]);
  });

  it("sharedWith finds a key used by two actions", () => {
    const b = effectiveBindings({ "selection.last": ["Ctrl+J"] });
    expect(sharedWith(b, "selection.last")).toEqual([
      { combo: "Ctrl+J", others: ["selection.next"] },
    ]);
    expect(sharedWith(b, "selection.next")).toEqual([
      { combo: "Ctrl+J", others: ["selection.last"] },
    ]);
    expect(sharedWith(b, "selection.prev")).toEqual([]);
  });
});
