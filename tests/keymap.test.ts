import { describe, expect, it } from "vitest";
import {
  ACTIONS,
  comboFromEvent,
  DEFAULT_KEYMAP,
  normalizeCombo,
  resolveKeymap,
  type KeyEventLike,
} from "../src/core/keymap";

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
  });

  it("handles the + key itself", () => {
    expect(normalizeCombo("Ctrl++")).toBe("Ctrl++");
    expect(normalizeCombo("+")).toBe("+");
  });

  it("drops Shift from printable symbols, where it is already implied", () => {
    expect(normalizeCombo("Shift+?")).toBe("?");
    expect(normalizeCombo("/")).toBe("/");
  });

  it("rejects invalid combos", () => {
    expect(normalizeCombo("")).toBeNull();
    expect(normalizeCombo("Hyper+K")).toBeNull();
    expect(normalizeCombo("Ctrl+NotAKey")).toBeNull();
    expect(normalizeCombo("Ctrl+")).toBeNull();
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

  it("uses the physical key with Ctrl/Alt, so layouts don't matter", () => {
    // On a Russian layout, Ctrl+J reports key "о" but code "KeyJ".
    expect(comboFromEvent(ev("о", { ctrlKey: true }, "KeyJ"))).toBe("Ctrl+J");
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
    expect(map.get("Escape")).toEqual(["query.clear", "ui.close"]);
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

  it("has a default for every action", () => {
    for (const action of ACTIONS) expect(DEFAULT_KEYMAP[action].length).toBeGreaterThan(0);
  });
});
