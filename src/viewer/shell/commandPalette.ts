/**
 * Wave 3A (W-S01 · FM-03) — Command Palette Pure Matcher & Modal Controller
 */

export interface PaletteCommand {
  readonly id: string;
  readonly label: string;
  readonly category: "Stage" | "Project" | "View" | "Tools" | "CAD" | "Authoring";
  readonly shortcut?: string;
  readonly keywords?: string;
  readonly run: () => void;
}

export function filterCommands(
  commands: readonly PaletteCommand[],
  query: string,
): PaletteCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...commands];
  const tokens = q.split(/\s+/).filter(Boolean);
  return commands.filter((cmd) => {
    const haystack = `${cmd.label} ${cmd.category} ${cmd.keywords ?? ""}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}

export function mountCommandPalette(
  getCommands: () => readonly PaletteCommand[],
): { open: () => void; close: () => void; destroy: () => void } {
  const backdrop = document.createElement("div");
  backdrop.className = "sh-cmd-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `<div class="sh-cmd-dialog" role="dialog" aria-modal="true" aria-label="Command palette" data-feature="FM-03">
    <div class="sh-cmd-head">
      <input type="search" id="sh-cmd-input" class="sh-cmd-input" placeholder="Jump to stage, project, STEP sample, or view preset…" autocomplete="off" />
      <kbd class="sh-kbd">Esc</kbd>
    </div>
    <ul id="sh-cmd-list" class="sh-cmd-list" role="listbox"></ul>
  </div>`;
  document.body.append(backdrop);

  const input = backdrop.querySelector<HTMLInputElement>("#sh-cmd-input")!;
  const list = backdrop.querySelector<HTMLUListElement>("#sh-cmd-list")!;
  let activeIdx = 0;
  let visible: PaletteCommand[] = [];

  function render() {
    visible = filterCommands(getCommands(), input.value);
    if (activeIdx >= visible.length) activeIdx = Math.max(0, visible.length - 1);
    if (!visible.length) {
      list.innerHTML = `<li class="sh-cmd-empty">No matching commands.</li>`;
      return;
    }
    list.innerHTML = visible
      .map(
        (cmd, i) => `<li role="option" aria-selected="${i === activeIdx}" data-idx="${i}" class="sh-cmd-item${i === activeIdx ? " active" : ""}">
          <span class="sh-cmd-cat">${cmd.category}</span>
          <span class="sh-cmd-label">${cmd.label}</span>
          ${cmd.shortcut ? `<kbd class="sh-kbd">${cmd.shortcut}</kbd>` : ""}
        </li>`,
      )
      .join("");
  }

  function runAt(idx: number) {
    const cmd = visible[idx];
    if (!cmd) return;
    close();
    cmd.run();
  }

  function open() {
    backdrop.hidden = false;
    input.value = "";
    activeIdx = 0;
    render();
    input.focus();
  }

  function close() {
    backdrop.hidden = true;
  }

  input.addEventListener("input", () => {
    activeIdx = 0;
    render();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (visible.length) {
        activeIdx = (activeIdx + 1) % visible.length;
        render();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (visible.length) {
        activeIdx = (activeIdx - 1 + visible.length) % visible.length;
        render();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      runAt(activeIdx);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  list.addEventListener("click", (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-idx]");
    if (item) runAt(Number(item.dataset.idx));
  });

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  const onGlobalKey = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (backdrop.hidden) open();
      else close();
    } else if (e.key === "Escape" && !backdrop.hidden) {
      close();
    }
  };
  document.addEventListener("keydown", onGlobalKey);

  return {
    open,
    close,
    destroy: () => {
      document.removeEventListener("keydown", onGlobalKey);
      backdrop.remove();
    },
  };
}
