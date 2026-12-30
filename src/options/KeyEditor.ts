// The settings page's key editor (docs/design.md §6.2): one row per action, its keys as
// chips that can be removed, an "Add key" button that records the next key combination,
// and a reset to the defaults.
import {
  ACTIONS,
  bindingProblem,
  comboFromEvent,
  DEFAULT_KEYMAP,
  effectiveBindings,
  sharedWith,
  type ActionName,
} from "../core/keymap";
import type { Browser } from "../ui/browser";
import { actionInfo, type ActionInfo } from "./actionInfo";

export interface KeyEditorOptions {
  /** Whose words the actions' names use. */
  browser: Browser;
  /** Called with the action's new full list of keys, or null to go back to the defaults. */
  change(action: ActionName, combos: string[] | null): void;
}

function sameKeys(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((combo) => b.includes(combo));
}

/** Whether these keys are the action's defaults, so no change needs storing. */
export function isDefault(action: ActionName, combos: string[]): boolean {
  return sameKeys(effectiveBindings({})[action], combos);
}

/** The note under an action whose key is also used by another action. */
function sharedNote(
  action: ActionName,
  combo: string,
  others: ActionName[],
  info: Record<ActionName, ActionInfo>,
): string {
  const label = (a: ActionName) => `“${info[a].label}”`;
  const first = ACTIONS.find((a) => a === action || others.includes(a)) ?? action;
  const runsFirst =
    first === action
      ? "This one runs first when it applies."
      : `${label(first)} runs first when it applies.`;
  return `${combo} is also used by ${others.map(label).join(", ")}. ${runsFirst}`;
}

export class KeyEditor {
  private readonly info: Record<ActionName, ActionInfo>;
  private overrides: Record<string, string[]> = {};
  private recording: ActionName | null = null;
  private error: { action: ActionName; message: string } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly options: KeyEditorOptions,
  ) {
    this.info = actionInfo(options.browser);
  }

  render(overrides: Record<string, string[]>): void {
    this.overrides = overrides;
    this.recording = null;
    const bindings = effectiveBindings(overrides);
    this.root.replaceChildren(...ACTIONS.map((action) => this.row(action, bindings)));
  }

  private row(action: ActionName, bindings: Record<ActionName, string[]>): HTMLElement {
    const info = this.info[action];
    const combos = bindings[action];
    const row = document.createElement("div");
    row.className = "opt-key-row";
    row.dataset.action = action;

    const name = document.createElement("div");
    name.className = "opt-key-label";
    name.textContent = info.label;
    if (info.when) {
      const when = document.createElement("span");
      when.className = "opt-dim";
      when.textContent = ` (${info.when})`;
      name.append(when);
    }

    const keys = document.createElement("div");
    keys.className = "opt-key-list";
    for (const combo of combos) keys.append(this.chip(action, combo, combos));
    if (combos.length === 0) {
      const none = document.createElement("span");
      none.className = "opt-dim";
      none.textContent = "No key";
      keys.append(none);
    }
    keys.append(this.addButton(action, combos));

    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "opt-link opt-key-reset";
    reset.textContent = "Reset";
    reset.title = `Back to the default: ${DEFAULT_KEYMAP[action].join(", ")}`;
    reset.hidden = !(action in this.overrides);
    reset.addEventListener("click", () => this.options.change(action, null));

    const notes = document.createElement("div");
    notes.className = "opt-key-notes";
    if (this.error?.action === action) {
      const error = document.createElement("p");
      error.className = "opt-error";
      error.setAttribute("role", "alert");
      error.textContent = this.error.message;
      notes.append(error);
      this.error = null;
    }
    for (const { combo, others } of sharedWith(bindings, action)) {
      const note = document.createElement("p");
      note.className = "opt-dim";
      note.textContent = sharedNote(action, combo, others, this.info);
      notes.append(note);
    }

    row.append(name, keys, reset, notes);
    return row;
  }

  private chip(action: ActionName, combo: string, combos: string[]): HTMLElement {
    const chip = document.createElement("span");
    chip.className = "opt-chip";
    const kbd = document.createElement("kbd");
    kbd.textContent = combo;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "opt-chip-remove";
    remove.textContent = "×";
    remove.title = `Remove ${combo}`;
    remove.setAttribute("aria-label", `Remove ${combo} from ${this.info[action].label}`);
    remove.addEventListener("click", () =>
      this.set(
        action,
        combos.filter((c) => c !== combo),
      ),
    );
    chip.append(kbd, remove);
    return chip;
  }

  private addButton(action: ActionName, combos: string[]): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "opt-key-add";
    button.textContent = "Add key";
    button.setAttribute("aria-label", `Add a key for ${this.info[action].label}`);

    const stop = () => {
      if (this.recording !== action) return;
      this.recording = null;
      button.textContent = "Add key";
      button.classList.remove("is-recording");
      button.removeAttribute("aria-pressed");
    };

    button.addEventListener("click", () => {
      if (this.recording === action) return stop();
      this.recording = action;
      button.textContent = "Press a key…";
      button.classList.add("is-recording");
      button.setAttribute("aria-pressed", "true");
    });
    button.addEventListener("blur", stop);
    button.addEventListener("keydown", (event) => {
      if (this.recording !== action) return;
      // Tab still moves the focus, so keyboard users can always leave the button.
      if (event.key === "Tab") return stop();
      const combo = comboFromEvent(event);
      if (!combo) return; // a modifier on its own: wait for the rest
      event.preventDefault();
      event.stopPropagation();
      stop();
      const problem = bindingProblem(action, combo);
      if (problem) {
        this.error = { action, message: `${combo}: ${problem}` };
        this.render(this.overrides);
        this.focusAdd(action);
        return;
      }
      if (!combos.includes(combo)) this.set(action, [...combos, combo]);
    });
    return button;
  }

  private set(action: ActionName, combos: string[]): void {
    this.options.change(action, isDefault(action, combos) ? null : combos);
  }

  /** Puts the focus back on an action's "Add key" button (after the list is redrawn). */
  focusAdd(action: ActionName): void {
    this.root.querySelector<HTMLButtonElement>(`[data-action="${action}"] .opt-key-add`)?.focus();
  }
}
