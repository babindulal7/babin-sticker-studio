import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, IconButton } from "../src/components/common/Button.jsx";

// A caller's style must be merged over the variant styles, not replace them, and the
// hover hooks must reach the rendered button through its class names.

describe("Button", () => {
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

describe("busy button accessibility and safety", () => {
  it("retains the action label and announces the busy state", () => {
    const html = renderToStaticMarkup(
      <Button loading loadingText="Saving data">
        Save item
      </Button>
    );
    expect(html).toContain("Save item");
    expect(html).toContain("Saving data");
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain(' disabled=""');
  });

  it("keeps submit and explicitly disabled buttons natively disabled", () => {
    const submit = renderToStaticMarkup(
      <Button type="submit" loading>
        Save
      </Button>
    );
    const disabled = renderToStaticMarkup(<Button disabled>Save</Button>);
    expect(submit).toContain(' disabled=""');
    expect(disabled).toContain(' disabled=""');
  });

  it("blocks a busy click even if the caller supplies an ARIA override", () => {
    const onClick = vi.fn();
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const button = Button({ children: "Save", loading: true, onClick, "aria-disabled": "false" });
    expect(button.props["aria-disabled"]).toBe("true");
    button.props.onClick(event);
    expect(onClick).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
  });
});
