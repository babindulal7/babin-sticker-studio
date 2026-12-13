import React from "react";
import { ChevronRight } from "lucide-react";
import { Modal } from "../common/Modal.jsx";
import { ICON_SIZE } from "../common/Icon.jsx";
import { MORE_ITEMS } from "./navItems.js";

/**
 * The phone bottom bar's More sheet: the destinations that do not fit as tabs (Job history, Import,
 * Production). A dialog, not a second <nav>; it is mounted only while open (Modal returns null when closed).
 * Escape closes it and focus returns to the More button (the Modal's focus trap restores it).
 * @param {Object} props
 * @param {boolean} props.isOpen
 * @param {() => void} props.onClose
 * @param {string} props.page the current page id, for aria-current
 * @param {(item: object) => void} props.onSelect called with the chosen NAV_ITEMS entry
 */
export function MoreSheet({ isOpen, onClose, page, onSelect, items = MORE_ITEMS }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="More" size="sm">
      <ul className="app-more-list">
        {items.map((item) => {
          const Glyph = item.icon;
          return (
            <li key={item.id}>
              <button
                type="button"
                className="app-more-item"
                aria-current={page === item.id ? "page" : undefined}
                onClick={() => onSelect(item)}
              >
                <Glyph size={ICON_SIZE.nav} strokeWidth={1.5} aria-hidden="true" focusable="false" />
                <span className="app-more-label">{item.label}</span>
                <ChevronRight size={ICON_SIZE.lg} strokeWidth={1.5} aria-hidden="true" focusable="false" />
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

export default MoreSheet;
