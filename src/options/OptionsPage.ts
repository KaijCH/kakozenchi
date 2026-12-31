// The settings page (docs/design.md §5, "Options page"). Every field in options.html
// names its setting with data-setting="section.key"; a change is saved straight away.
// What touches Edge is passed in (OptionsDeps), so tests can run the page with fakes.
import type { ActionName } from "../core/keymap";
import type { Settings } from "../settings/schema";
import { sanitizeSettings } from "../settings/store";
import { capitalized, type Browser } from "../ui/browser";
import { applyTheme } from "../ui/theme";
import { KeyEditor } from "./KeyEditor";

export interface OptionsDeps {
  load(): Promise<Settings>;
  /** Saves and returns what was actually saved (sanitized). */
  save(settings: Settings): Promise<Settings>;
  reset(): Promise<void>;
  /** Calls back when settings change elsewhere (another window). */
  watch(listener: (settings: Settings) => void): void;
  /** The current global shortcut of each command, by command name; "" when none is set. */
  globalShortcuts(): Promise<Record<string, string>>;
  /** The browser the page runs in: its words, and the address of its shortcuts page. */
  browser: Browser;
  /** Opens the browser's shortcuts page; rejects if the browser doesn't allow it. */
  openShortcutsPage(): Promise<void>;
  confirm(message: string): boolean;
  version: string;
}

type Field = HTMLInputElement | HTMLSelectElement;

function get(settings: Settings, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>((value, key) => (value as Record<string, unknown>)?.[key], settings);
}

function set(settings: Settings, path: string, value: unknown): Settings {
  const copy = structuredClone(settings);
  const keys = path.split(".");
  const last = keys.pop();
  if (last === undefined) return copy;
  const parent = keys.reduce<Record<string, unknown>>(
    (obj, key) => obj[key] as Record<string, unknown>,
    copy as unknown as Record<string, unknown>,
  );
  parent[last] = value;
  return copy;
}

export class OptionsPage {
  private settings!: Settings;
  private readonly fields: Field[];
  private readonly keys: KeyEditor;
  private readonly saved: HTMLElement;
  private savedTimer: ReturnType<typeof setTimeout> | undefined;
  private focusAfterRender: ActionName | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: OptionsDeps,
  ) {
    this.fields = [...root.querySelectorAll<Field>("[data-setting]")];
    this.saved = this.part(".opt-saved");
    // Before anything is loaded, so the page never shows a gap where these words go.
    const { saved, shortcutsPageUrl } = deps.browser;
    this.part(".opt-saved-title").textContent = capitalized(saved.many);
    this.part(".opt-saved-word").textContent = saved.many;
    this.part(".opt-shortcuts-url").textContent = shortcutsPageUrl;
    this.keys = new KeyEditor(this.part(".opt-keys"), {
      browser: deps.browser,
      change: (action, combos) => {
        const keymap = { ...this.settings.keymap };
        if (combos) keymap[action] = combos;
        else delete keymap[action];
        this.focusAfterRender = action;
        void this.save({ ...this.settings, keymap });
      },
    });

    for (const field of this.fields) {
      field.addEventListener("change", () => void this.save(this.fromField(field)));
    }
    this.part(".opt-reset-keys").addEventListener("click", () => {
      void this.save({ ...this.settings, keymap: {} });
    });
    this.part(".opt-reset-all").addEventListener("click", () => void this.resetAll());
    this.part(".opt-change-shortcut").addEventListener("click", () => void this.openShortcuts());
    this.part(".opt-version").textContent = deps.version;
  }

  async start(): Promise<void> {
    this.settings = await this.deps.load();
    this.render();
    void this.showShortcuts();
    this.deps.watch((settings) => {
      this.settings = settings;
      this.render();
    });
    // Coming back from the browser's shortcuts page: show the new shortcut.
    window.addEventListener("focus", () => void this.showShortcuts());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void this.showShortcuts();
    });
  }

  private part<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`OptionsPage: missing ${selector}`);
    return element;
  }

  // ---- showing settings -----------------------------------------------------------

  private render(): void {
    for (const field of this.fields) this.toField(field);
    applyTheme(this.settings.ui.theme);
    this.keys.render(this.settings.keymap);
    if (this.focusAfterRender) {
      this.keys.focusAdd(this.focusAfterRender);
      this.focusAfterRender = null;
    }
  }

  private toField(field: Field): void {
    const value = get(this.settings, field.dataset.setting ?? "");
    if (field instanceof HTMLSelectElement) {
      field.value = String(value);
    } else if (field.type === "checkbox") {
      field.checked = Array.isArray(value) ? value.includes(field.value) : value === true;
    } else if (field.type === "radio") {
      field.checked = field.value === value;
    } else {
      field.value = String(value);
    }
  }

  /** The settings with this field's new value in them. */
  private fromField(field: Field): Settings {
    const path = field.dataset.setting ?? "";
    const current = get(this.settings, path);
    let value: unknown = field.value;
    if (field instanceof HTMLInputElement && field.type === "checkbox") {
      value = Array.isArray(current)
        ? field.checked
          ? [...current, field.value]
          : current.filter((v) => v !== field.value)
        : field.checked;
    } else if (field instanceof HTMLInputElement && field.type === "number") {
      value = field.valueAsNumber;
    }
    return set(this.settings, path, value);
  }

  // ---- saving ---------------------------------------------------------------------

  private async save(next: Settings): Promise<void> {
    try {
      this.settings = await this.deps.save(sanitizeSettings(next));
      this.flash("Saved");
    } catch (error) {
      this.flash(`Couldn't save: ${error instanceof Error ? error.message : String(error)}`, true);
    }
    this.render(); // also puts back a cleaned value, e.g. a number outside its range
  }

  private async resetAll(): Promise<void> {
    if (!this.deps.confirm("Reset every Kakozenchi setting, including keys, to the defaults?")) {
      return;
    }
    await this.deps.reset();
    this.settings = sanitizeSettings(undefined);
    this.render();
    this.flash("All settings are back to the defaults");
  }

  private flash(message: string, isError = false): void {
    this.saved.textContent = message;
    this.saved.classList.toggle("opt-error", isError);
    this.saved.hidden = false;
    clearTimeout(this.savedTimer);
    if (!isError) this.savedTimer = setTimeout(() => (this.saved.hidden = true), 2000);
  }

  // ---- the global shortcut ----------------------------------------------------------

  private async showShortcuts(): Promise<void> {
    const shortcuts = await this.deps.globalShortcuts().catch((): Record<string, string> => ({}));
    let anyUnset = false;
    for (const kbd of this.root.querySelectorAll<HTMLElement>(".opt-global")) {
      const shortcut = shortcuts[kbd.dataset.command ?? ""] ?? "";
      kbd.textContent = shortcut || "Not set";
      kbd.classList.toggle("is-unset", !shortcut);
      if (!shortcut) anyUnset = true;
    }
    this.part(".opt-global-unset").hidden = !anyUnset;
  }

  private async openShortcuts(): Promise<void> {
    try {
      await this.deps.openShortcutsPage();
    } catch {
      this.part(".opt-shortcut-fallback").hidden = false;
    }
  }
}
