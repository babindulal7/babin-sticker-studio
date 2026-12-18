// ST-42: Global Command Palette (Ctrl/Cmd+K) for searchable navigation, actions,
// equipment library items, and saved Free Design projects.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Layers, Package, Printer, Settings, Sun, Moon, Sparkles, FolderOpen, Clock } from "lucide-react";
import { Modal } from "./Modal.jsx";
import { loadFreeDesignState } from "../../utils/freeDesignStore.js";

const RECENT_KEY = "babin_v2_cmd_recent";

function loadRecentIds() {
  try {
    const raw = sessionStorage.getItem(RECENT_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentId(id) {
  try {
    const next = [id, ...loadRecentIds().filter((x) => x !== id)].slice(0, 6);
    sessionStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function CommandPalette({
  open,
  onClose,
  items = [],
  theme = "light",
  onNavigate,
  onOpenFreeDesign,
  onOpenMyDesigns,
  onOpenSettings,
  onOpenQuickScan,
  onToggleTheme,
  onSelectEquipment,
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [savedProjects, setSavedProjects] = useState([]);
  const [recentIds, setRecentIds] = useState(() => loadRecentIds());
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery("");
    setActiveIndex(0);
    setRecentIds(loadRecentIds());
    let active = true;
    loadFreeDesignState()
      .then((state) => {
        if (active) setSavedProjects(state.projects || []);
      })
      .catch(() => {});
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open]);

  const allCommands = useMemo(() => {
    const actions = [
      {
        id: "nav-library",
        group: "Navigation",
        label: "Go to Library",
        hint: "Alt+1",
        keywords: "inventory equipment catalog items",
        icon: Package,
        run: () => onNavigate?.("library"),
      },
      {
        id: "nav-designer",
        group: "Navigation",
        label: "Go to Quick Designer",
        hint: "Alt+2",
        keywords: "products equipment sticker editor",
        icon: Layers,
        run: () => onNavigate?.("designer"),
      },
      {
        id: "nav-free-design",
        group: "Designer",
        label: "Open Free Designer (40×40 mm)",
        hint: "V2 Canvas",
        keywords: "canva custom vector freeform sticker blank",
        icon: Sparkles,
        run: () => onOpenFreeDesign?.(),
      },
      {
        id: "nav-my-designs",
        group: "Designer",
        label: "Open My Designs",
        hint: "Projects",
        keywords: "saved templates projects recovery",
        icon: FolderOpen,
        run: () => onOpenMyDesigns?.(),
      },
      {
        id: "nav-print",
        group: "Navigation",
        label: "Go to Print Queue",
        hint: "Alt+3",
        keywords: "queue sheet a4 thermal print",
        icon: Printer,
        run: () => onNavigate?.("print"),
      },
      {
        id: "nav-production",
        group: "Navigation",
        label: "Go to Production",
        hint: "Alt+4",
        keywords: "printers paper profiles calibration layouts",
        icon: Layers,
        run: () => onNavigate?.("production"),
      },
      {
        id: "act-settings",
        group: "Actions",
        label: "Open App Settings",
        hint: "Ctrl+,",
        keywords: "preferences logo backup updates qr",
        icon: Settings,
        run: () => onOpenSettings?.(),
      },
      {
        id: "act-scan",
        group: "Actions",
        label: "Open Quick Scan & Lookup",
        hint: "/",
        keywords: "barcode qr scanner lookup",
        icon: Search,
        run: () => onOpenQuickScan?.(),
      },
      {
        id: "act-theme",
        group: "Actions",
        label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
        hint: "Appearance",
        keywords: "dark light mode theme appearance",
        icon: theme === "dark" ? Sun : Moon,
        run: () => onToggleTheme?.(),
      },
    ];

    const projectCmds = savedProjects.slice(0, 12).map((p) => ({
      id: `proj-${p.id}`,
      group: "Saved Projects",
      label: p.name || "Untitled Sticker",
      hint: `${p.widthMm}×${p.heightMm} mm`,
      keywords: `free design project ${p.shape || ""}`,
      icon: FolderOpen,
      run: () => onOpenMyDesigns?.(),
    }));

    const equipCmds = items.slice(0, 25).map((item) => ({
      id: `eq-${item.id || item.sku}`,
      group: "Equipment Library",
      label: `${item.sku || "NO-SKU"} · ${item.name || "Unnamed"}`,
      hint: item.category || "Equipment",
      keywords: `${item.sku || ""} ${item.name || ""} ${item.category || ""} ${item.serial_number || ""}`,
      icon: Package,
      run: () => onSelectEquipment?.(item),
    }));

    return [...actions, ...projectCmds, ...equipCmds];
  }, [
    items,
    savedProjects,
    theme,
    onNavigate,
    onOpenFreeDesign,
    onOpenMyDesigns,
    onOpenSettings,
    onOpenQuickScan,
    onToggleTheme,
    onSelectEquipment,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentSet = new Set(recentIds);
      const recents = recentIds
        .map((id) => allCommands.find((c) => c.id === id))
        .filter(Boolean)
        .map((c) => ({ ...c, group: "Recent", icon: Clock }));
      const rest = allCommands.filter((c) => !recentSet.has(c.id)).slice(0, 14);
      return [...recents, ...rest];
    }
    return allCommands
      .filter((c) => `${c.label} ${c.group} ${c.keywords || ""}`.toLowerCase().includes(q))
      .slice(0, 18);
  }, [allCommands, query, recentIds]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const runCommand = (cmd) => {
    if (!cmd) return;
    saveRecentId(cmd.id);
    onClose?.();
    cmd.run?.();
  };

  if (!open) return null;

  return (
    <Modal isOpen={open} onClose={onClose} title="Command Palette">
      <div className="cmd-palette" data-testid="command-palette">
        <div className="cmd-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="ui-input cmd-search-input"
            aria-label="Search commands, equipment, and projects"
            placeholder="Type a command, SKU, equipment name, or project..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
              } else if (e.key === "Enter" && filtered[activeIndex]) {
                e.preventDefault();
                runCommand(filtered[activeIndex]);
              }
            }}
          />
        </div>

        <div className="cmd-list" role="listbox" aria-label="Command results">
          {filtered.length === 0 ? (
            <p className="ui-help" style={{ padding: "14px 8px" }}>
              No matching commands, equipment, or saved projects.
            </p>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon || Layers;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={`${cmd.group}-${cmd.id}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`cmd-item${isSelected ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runCommand(cmd)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span className="cmd-item-label">{cmd.label}</span>
                  <span className="cmd-item-meta">
                    {cmd.group} · {cmd.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
