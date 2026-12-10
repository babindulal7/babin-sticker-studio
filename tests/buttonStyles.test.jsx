import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, IconButton } from "../src/components/common/Button.jsx";

// A caller's style must be merged over the variant styles, not replace them, and the
// hover hooks must reach the rendered button through its class names.

describe("Button", () => {
  it("keeps a busy button focusable and labelled while preventing duplicate activation", () => {
    const action = vi.fn();
    const preventDefault = vi.fn();
    const element = Button({ loading: true, onClick: action, children: "Save" });
    expect(element.props.disabled).toBe(false);
    expect(element.props["aria-disabled"]).toBe("true");
    element.props.onClick({ preventDefault });
    expect(action).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalledOnce();
    const html = renderToStaticMarkup(<Button loading>Save</Button>);
    expect(html).toContain("Save");
    expect(html).toContain('role="status"');
  });

  it("still uses native disabled behavior for explicitly disabled actions", () => {
    const action = vi.fn();
    const element = Button({ disabled: true, onClick: action, children: "Delete" });
    expect(element.props.disabled).toBe(true);
    element.props.onClick({ preventDefault: vi.fn() });
    expect(action).not.toHaveBeenCalled();
  });

  it("keeps the variant background when the caller passes a style", () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" style={{ marginTop: 4 }}>
        Save
      </Button>
    );
    expect(html).toContain("background:var(--red)");
    expect(html).toContain("margin-top:4px");
  });

  it("lets the caller's style win over the default", () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" style={{ background: "red" }}>
        Save
      </Button>
    );
    expect(html).toContain("background:red");
    expect(html).not.toContain("background:var(--red)");
  });

  it("adds the variant class and merges a caller class", () => {
    const html = renderToStaticMarkup(
      <Button variant="ghost" className="extra">
        Cancel
      </Button>
    );
    expect(html).toContain('class="ui-btn ui-btn-ghost extra"');
  });
});

describe("IconButton", () => {
  it("keeps its icon padding when the caller passes a style", () => {
    const html = renderToStaticMarkup(
      <IconButton ariaLabel="Close" style={{ color: "red" }}>
        x
      </IconButton>
    );
    expect(html).toContain("padding:6px");
    expect(html).toContain("color:red");
  });
});
