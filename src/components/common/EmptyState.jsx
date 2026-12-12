import React from "react";

/**
 * What to show when a list has nothing in it: an icon, one line saying why, and what to do next.
 * @param {Object} props
 * @param {React.ComponentType<any>} [props.icon] a lucide icon component
 * @param {React.ReactNode} props.title
 * @param {React.ReactNode} [props.children] the explanation
 * @param {React.ReactNode} [props.actions] buttons
 * @param {"h3"|"p"} [props.as="p"] use "h3" only inside a section that has an h2
 */
export function EmptyState({ icon: Glyph, title, children, actions, as: Heading = "p", className }) {
  return (
    <div className={["ui-empty", className].filter(Boolean).join(" ")}>
      {Glyph && (
        <span className="ui-empty-icon">
          <Glyph size={20} aria-hidden="true" focusable="false" />
        </span>
      )}
      {title && <Heading className="ui-empty-title">{title}</Heading>}
      {children && <p className="ui-empty-text">{children}</p>}
      {actions && <div className="ui-empty-actions">{actions}</div>}
    </div>
  );
}

export default EmptyState;
