// In-UI keybindings (docs/design.md §6.2). Code never checks for specific keys: keydown events
// are turned into normalized combos ("Ctrl+Shift+K"), looked up in the keymap, and the
// matching action names are dispatched.

export const ACTIONS = [
  "selection.next",
  "selection.prev",
  "selection.first",
  "selection.last",
  "result.activate",
  "result.secondary",
  "tab.close",
  "favorite.remove",
  "query.focus",
  "query.clear",
  // Last, so that a key shared with another action goes to that action first.
  "duplicates.closeInWindow",
  "duplicates.closeInAll",
] as const;

export type ActionName = (typeof ACTIONS)[number];

/** What each action does, for the settings page. `when` says when it applies. */
export const ACTION_INFO: Record<ActionName, { label: string; when?: string }> = {
  "selection.next": { label: "Next result" },
  "selection.prev": { label: "Previous result" },
  "selection.first": { label: "First result" },
  "selection.last": { label: "Last result" },
  "result.activate": { label: "Open the selected result" },
  "result.secondary": { label: "Open in the current tab", when: "on a favorite" },
  "tab.close": { label: "Close the selected tab", when: "on an open tab" },
  "favorite.remove": { label: "Remove the selected favorite", when: "on a favorite" },
  "query.focus": { label: "Go back to the search box", when: "when the cursor is elsewhere" },
  "query.clear": { label: "Clear the search", when: "when there is text" },
  "duplicates.closeInWindow": {
    label: "Close duplicate tabs in this window",
    when: "when the search box is empty",
  },
  "duplicates.closeInAll": {
    label: "Close duplicate tabs in all windows",
    when: "when the search box is empty",
  },
};

/**
 * Default bindings. When the user binds one combo to several actions, they are tried
 * in ACTIONS order and the first one that applies handles the key. There is no action
 * that closes the side panel, so no key can do it (docs/design.md §5.3).
 */
export const DEFAULT_KEYMAP: Record<ActionName, string[]> = {
  "selection.next": ["ArrowDown", "Ctrl+J"],
  "selection.prev": ["ArrowUp", "Ctrl+K"],
  // Not plain Home/End: those move the text cursor in the search box.
  "selection.first": ["Ctrl+Home"],
  "selection.last": ["Ctrl+End"],
  "result.activate": ["Enter"],
  "result.secondary": ["Ctrl+Enter"],
  "tab.close": ["Ctrl+Shift+Backspace"],
  // No default: a removed favorite can't be brought back from the panel (docs/design.md §6.2).
  "favorite.remove": [],
  "query.focus": ["/"],
  "query.clear": ["Escape"],
  // No defaults: they close tabs, so the user chooses keys for them (docs/design.md §6.2).
  "duplicates.closeInWindow": [],
  "duplicates.closeInAll": [],
};

const MODIFIER_ORDER = ["Ctrl", "Alt", "Shift", "Meta"] as const;
type Modifier = (typeof MODIFIER_ORDER)[number];

const MODIFIER_ALIASES: Record<string, Modifier> = {
  ctrl: "Ctrl",
  control: "Ctrl",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  meta: "Meta",
  cmd: "Meta",
  command: "Meta",
  win: "Meta",
  windows: "Meta",
};

const NAMED_KEYS = [
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  "Escape",
  "Backspace",
  "Delete",
  "Tab",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Insert",
  "Space",
  ...Array.from({ length: 24 }, (_, i) => `F${i + 1}`),
];
const NAMED_KEY_LOOKUP = new Map(NAMED_KEYS.map((k) => [k.toLowerCase(), k]));
const KEY_ALIASES: Record<string, string> = {
  esc: "Escape",
  del: "Delete",
  return: "Enter",
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  " ": "Space",
  spacebar: "Space",
};

const MODIFIER_KEYS = new Set(["Control", "Alt", "AltGraph", "Shift", "Meta", "OS"]);

/** Normalizes a key name; returns null for names that aren't a single key. */
function normalizeKey(key: string): string | null {
  const alias = KEY_ALIASES[key.toLowerCase()] ?? KEY_ALIASES[key];
  if (alias) return alias;
  const named = NAMED_KEY_LOOKUP.get(key.toLowerCase());
  if (named) return named;
  if (Array.from(key).length === 1) return key.toUpperCase();
  return null;
}

/** Whether a normalized key is a printable symbol (like "/" or "?"), not a letter or digit. */
function isPrintableSymbol(key: string): boolean {
  return (
    Array.from(key).length === 1 && !/^[0-9]$/.test(key) && key.toLowerCase() === key.toUpperCase()
  );
}

function build(modifiers: Set<Modifier>, key: string): string {
  // Shift is already part of printable symbols ("?" is Shift+/), so it isn't listed.
  if (isPrintableSymbol(key)) modifiers.delete("Shift");
  return [...MODIFIER_ORDER.filter((m) => modifiers.has(m)), key].join("+");
}

/**
 * Parses a combo written by a person or stored in settings ("ctrl+shift+k", "Esc",
 * "Ctrl++") into normalized form ("Ctrl+Shift+K"). Returns null when it isn't valid.
 */
export function normalizeCombo(combo: string): string | null {
  if (!combo.trim()) return null;
  // In "Ctrl+ " the last space is the Space key; after the + key ("Ctrl++ ") it is just padding.
  const start = combo.trimStart();
  const trimmed = /[^+]\+ $/.test(start) ? start : combo.trim();
  const parts = trimmed.endsWith("++")
    ? [...trimmed.slice(0, -2).split("+"), "+"]
    : trimmed === "+"
      ? ["+"]
      : trimmed.split("+");
  const keyPart = parts.pop();
  if (keyPart === undefined || keyPart === "") return null;
  const modifiers = new Set<Modifier>();
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.trim().toLowerCase()];
    if (!modifier) return null;
    modifiers.add(modifier);
  }
  const key = normalizeKey(keyPart === " " ? keyPart : keyPart.trim());
  return key ? build(modifiers, key) : null;
}

/** The parts of a KeyboardEvent this module needs (a real event satisfies it). */
export interface KeyEventLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

/**
 * Turns a keydown event into a normalized combo, or null for a bare modifier press.
 * With Ctrl, Alt or Meta held, letters and digits come from the physical key
 * (`event.code`), so bindings work the same on every keyboard layout.
 */
export function comboFromEvent(event: KeyEventLike): string | null {
  if (MODIFIER_KEYS.has(event.key) || event.key === "Dead" || event.key === "Unidentified") {
    return null;
  }
  const modifiers = new Set<Modifier>();
  if (event.ctrlKey) modifiers.add("Ctrl");
  if (event.altKey) modifiers.add("Alt");
  if (event.shiftKey) modifiers.add("Shift");
  if (event.metaKey) modifiers.add("Meta");

  let key: string | null = null;
  if (event.ctrlKey || event.altKey || event.metaKey) {
    const physical = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(event.code);
    if (physical) key = physical[1] ?? physical[2] ?? null;
  }
  key ??= normalizeKey(event.key);
  return key ? build(modifiers, key) : null;
}

/** Each action's bindings after the user's changes, normalized, invalid ones dropped. */
export function effectiveBindings(
  overrides: Partial<Record<string, string[]>> = {},
): Record<ActionName, string[]> {
  const result = {} as Record<ActionName, string[]>;
  for (const action of ACTIONS) {
    const combos = (overrides[action] ?? DEFAULT_KEYMAP[action])
      .map(normalizeCombo)
      .filter((c): c is string => c !== null);
    result[action] = [...new Set(combos)];
  }
  return result;
}

/**
 * Whether pressing the combo in the search box would type a character (a letter, digit,
 * symbol or space, with no Ctrl, Alt or Meta). Binding such a key would stop it being
 * typed, so the settings page refuses it, except for `query.focus`, which only runs when
 * the cursor is not in the search box.
 */
export function typesText(combo: string): boolean {
  const normalized = normalizeCombo(combo);
  if (!normalized) return false;
  const parts =
    normalized === "+" || normalized.endsWith("++")
      ? [...normalized.slice(0, -2).split("+").filter(Boolean), "+"]
      : normalized.split("+");
  const key = parts.pop() ?? "";
  if (parts.some((m) => m === "Ctrl" || m === "Alt" || m === "Meta")) return false;
  return key === "Space" || Array.from(key).length === 1;
}

/** Why a combo can't be bound to an action, or null when it can. */
export function bindingProblem(action: ActionName, combo: string): string | null {
  if (!normalizeCombo(combo)) return "That isn't a key the extension can use.";
  if (action !== "query.focus" && typesText(combo)) {
    return "That key types text in the search box. Add Ctrl or Alt to it.";
  }
  return null;
}

/** The other actions that share one of this action's combos, in ACTIONS order. */
export function sharedWith(
  bindings: Record<ActionName, string[]>,
  action: ActionName,
): Array<{ combo: string; others: ActionName[] }> {
  return bindings[action]
    .map((combo) => ({
      combo,
      others: ACTIONS.filter((other) => other !== action && bindings[other].includes(combo)),
    }))
    .filter((entry) => entry.others.length > 0);
}

/**
 * Combines the defaults with the user's changes into a lookup from combo to actions.
 * An override replaces all of that action's default bindings. Invalid combos and
 * unknown action names are ignored.
 */
export function resolveKeymap(
  overrides: Partial<Record<string, string[]>> = {},
): Map<string, ActionName[]> {
  const lookup = new Map<string, ActionName[]>();
  for (const action of ACTIONS) {
    const combos = overrides[action] ?? DEFAULT_KEYMAP[action];
    for (const combo of combos) {
      const normalized = normalizeCombo(combo);
      if (!normalized) continue;
      const actions = lookup.get(normalized) ?? [];
      if (!actions.includes(action)) actions.push(action);
      lookup.set(normalized, actions);
    }
  }
  return lookup;
}
