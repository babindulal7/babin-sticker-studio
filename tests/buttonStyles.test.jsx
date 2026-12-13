import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, IconButton } from "../src/components/common/Button.jsx";

// The button's look comes from the .ui-btn classes, not from inline styles. A caller's style is still
// passed through, last, so a caller can add a margin or override a colour deliberately.

describe("Button", () => {
  it("renders the variant class and passes a caller style through", () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" style={{ marginTop: 4 }}>
        Save
      </Button>
    );
    expect(html).toContain('class="ui-btn ui-btn-primary"');
    expect(html).toContain("margin-top:4px");
  });

  it("lets the caller's style win", () => {
    const html = renderToStaticMarkup(
      <Button variant="primary" style={{ background: "red" }}>
        Save
      </Button>
    );
    expect(html).toContain("background:red");
  });

  it("adds the variant class and merges a caller class, with no class for the default size", () => {
    const html = renderToStaticMarkup(
      <Button variant="ghost" className="extra">
        Cancel
      </Button>
    );
    expect(html).toContain('class="ui-btn ui-btn-ghost extra"');
  });

  it("adds a class for the small and tall sizes", () => {
    const html = renderToStaticMarkup(
      <Button size="sm" tall>
        Add
      </Button>
    );
    expect(html).toContain("ui-btn--sm");
    expect(html).toContain("ui-btn--tall");
  });

  it("shows a spinner, keeps the label, and disables the button while loading", () => {
    const html = renderToStaticMarkup(<Button loading>Print</Button>);
    expect(html).toContain("ui-spinner");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disabled");
    expect(html).toContain("Print");
  });

  it("sets no inline layout of its own", () => {
    const html = renderToStaticMarkup(<Button>Save</Button>);
    expect(html).not.toContain("style=");
    expect(html).not.toContain("font-size:");
    expect(html).not.toContain("padding:");
  });

  it("accepts the kit's selector and danger variants", () => {
    expect(renderToStaticMarkup(<Button variant="selector">Sort</Button>)).toContain("ui-btn-selector");
    expect(renderToStaticMarkup(<Button variant="danger">Delete</Button>)).toContain("ui-btn-danger");
  });
});

describe("IconButton", () => {
  it("is a 44 px icon button named by its aria-label, and keeps a caller style", () => {
    const html = renderToStaticMarkup(
      <IconButton ariaLabel="Close" style={{ color: "red" }}>
        x
      </IconButton>
    );
    expect(html).toContain("ui-btn--icon");
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('title="Close"');
    expect(html).toContain("color:red");
  });
});
