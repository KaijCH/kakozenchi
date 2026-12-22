// The buttons that close duplicate tabs, in the empty side panel (docs/design.md §5.4).
//
// The message line and the two buttons are one block, outside the result list, built
// once in sidepanel.html and only changed in place: the panel's reloads replace
// everything inside the result list, which would wipe the message, lose the focus and
// drop a click in progress. A hidden button keeps its place (visibility: hidden), so the
// other never moves under the mouse pointer.
import {
  closedMessage,
  closeLabel,
  planDuplicates,
  type DuplicateScope,
  type DuplicateTab,
} from "../core/duplicates";

export interface DuplicateButtonsOptions {
  /** Reads the open tabs (sources/tabs.ts, loadDuplicateTabs). */
  load(): Promise<DuplicateTab[]>;
  /** Closes tabs; returns how many closed (actions.ts, closeTabs). */
  close(tabIds: number[]): Promise<number>;
  /** The Edge window the panel belongs to. */
  windowId: number | undefined;
  /** Puts the cursor back in the search box. */
  focusSearch(): void;
}

/** How long a message stays (§5.4). */
export const MESSAGE_MS = 2000;

/**
 * How long the message line stays empty before a message that replaces another one
 * appears, so screen readers announce it even when the text is the same (§5.4).
 */
export const REANNOUNCE_MS = 50;

const SCOPES: readonly DuplicateScope[] = ["window", "all"];

export class DuplicateButtons {
  private readonly message: HTMLElement;
  private readonly buttons: Record<DuplicateScope, HTMLButtonElement>;
  /** The search box is empty, so the block is shown. */
  private shown = false;
  /** The setting ui.showDuplicateButtons. */
  private buttonsOn = false;
  /** How many tabs each button would close, from the last count. */
  private counts: Record<DuplicateScope, number> = { window: 0, all: 0 };
  /** From a click until the tabs are closed: both buttons are greyed out. */
  private busy = false;
  /** Counts the reads, so only the newest count is shown (like SearchView.reloads). */
  private reads = 0;
  private messageTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly block: HTMLElement,
    private readonly options: DuplicateButtonsOptions,
  ) {
    this.message = part(block, ".kz-dupes-message");
    this.buttons = {
      window: part(block, '.kz-dupes-button[data-scope="window"]'),
      all: part(block, '.kz-dupes-button[data-scope="all"]'),
    };
    for (const scope of SCOPES) {
      this.buttons[scope].addEventListener("click", () => void this.run(scope));
    }
    this.render();
  }

  /**
   * Shows the block while the search box is empty, and counts while it is shown with
   * the buttons turned on. Counting starts again at once when either becomes true.
   */
  setState(shown: boolean, buttonsOn: boolean): void {
    const wasCounting = this.counting;
    if (!shown) this.clearMessage(); // typing hides the message with the buttons
    this.shown = shown;
    this.buttonsOn = buttonsOn;
    if (!this.counting) this.reads++; // a count still on its way is no longer wanted
    this.render();
    if (this.counting && !wasCounting) void this.refresh();
  }

  /** The open tabs changed: counts again if counting (§5.4, "Counting"). */
  tabsChanged(): void {
    if (this.counting) void this.refresh();
  }

  /** Closes the duplicates of one scope: a button click or its key action (§3.5). */
  async run(scope: DuplicateScope): Promise<void> {
    if (this.busy) return; // a double click doesn't start a second run
    this.busy = true;
    this.reads++; // a count started before the click would be out of date
    this.render();
    let text: string;
    try {
      // The plan is made again from a fresh read: the count shown may be a moment old.
      const tabs = await this.options.load();
      const { close } = planDuplicates(tabs, this.options.windowId, scope);
      text =
        close.length === 0 ? "No duplicate tabs" : closedMessage(await this.options.close(close));
    } catch {
      text = "Couldn't close the tabs. Try again.";
    }
    this.busy = false;
    this.showMessage(text);
    this.render();
    await this.refresh();
  }

  private get counting(): boolean {
    return this.shown && this.buttonsOn;
  }

  private async refresh(): Promise<void> {
    if (!this.counting) return;
    const read = ++this.reads;
    let tabs: DuplicateTab[];
    try {
      tabs = await this.options.load();
    } catch {
      tabs = []; // can't read the tabs: show no buttons rather than old numbers
    }
    if (read !== this.reads) return; // a newer count (or a click) has started since
    const windowId = this.options.windowId;
    this.counts = {
      window: planDuplicates(tabs, windowId, "window").close.length,
      all: planDuplicates(tabs, windowId, "all").close.length,
    };
    this.render();
  }

  private render(): void {
    this.block.hidden = !this.shown;
    for (const scope of SCOPES) {
      const button = this.buttons[scope];
      const count = this.counts[scope];
      const visible = this.shown && this.buttonsOn && count > 0;
      if (count > 0) button.textContent = closeLabel(count, scope);
      button.classList.toggle("is-hidden", !visible);
      // Greyed out, but not `disabled`: Edge moves the focus off a button that becomes
      // disabled, to the page body (checked in Edge, 2026-12-22).
      button.classList.toggle("is-busy", this.busy);
      button.setAttribute("aria-disabled", String(this.busy));
      // A button that disappears with the focus sends the cursor back to the search box.
      // This check must stay here, right where the button is hidden: Edge moves the
      // focus off a hidden button to the page body one frame later (checked in Edge,
      // 2026-12-22), and after that nothing tells that this button had it.
      if (!visible && document.activeElement === button) this.options.focusSearch();
    }
  }

  private showMessage(text: string): void {
    clearTimeout(this.messageTimer);
    if (this.message.textContent === "") {
      this.revealMessage(text);
      return;
    }
    // A message is still showing. Screen readers announce the line (role="status") when
    // its text changes, so the same message twice in a row ("No duplicate tabs") would
    // be heard only once. Emptying the line first, and putting the text in a moment
    // later, makes every message a change.
    this.message.textContent = "";
    this.messageTimer = setTimeout(() => this.revealMessage(text), REANNOUNCE_MS);
  }

  /** Puts the text in the message line, for MESSAGE_MS. */
  private revealMessage(text: string): void {
    this.message.textContent = text;
    this.messageTimer = setTimeout(() => this.clearMessage(), MESSAGE_MS);
  }

  /** Empties the message line, also dropping a message still waiting to appear. */
  private clearMessage(): void {
    clearTimeout(this.messageTimer);
    this.message.textContent = "";
  }
}

function part<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`DuplicateButtons: missing ${selector}`);
  return element;
}
