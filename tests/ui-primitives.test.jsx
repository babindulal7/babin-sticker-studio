import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Plus } from "lucide-react";
import {
  EmptyState,
  Field,
  Input,
  InlineAlert,
  Menu,
  QuantityStepper,
  SegmentedControl,
  Select,
  Skeleton,
  StatusChip,
  Tabs,
  Textarea,
} from "../src/components/common/index.js";
import { ConfirmDialog } from "../src/components/common/Modal.jsx";
import { COMPONENT_CSS } from "../src/config/css/components.js";

const html = (node) => renderToStaticMarkup(node);

describe("StatusChip", () => {
  it("always has an icon and its word, in every tone", () => {
    for (const tone of ["gray", "blue", "green", "amber", "orange", "red", "dim"]) {
      const out = html(<StatusChip tone={tone}>Queued</StatusChip>);
      expect(out, tone).toContain("<svg");
      expect(out, tone).toContain("Queued");
      expect(out, tone).toContain(`ui-status--${tone}`);
    }
  });

  it("marks the icon decorative and adds the solid modifier on request", () => {
    const out = html(
      <StatusChip tone="red" solid>
        Failed
      </StatusChip>
    );
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain("ui-status--solid");
  });
});

describe("InlineAlert", () => {
  it("renders nothing with no title and no content (never an empty live region)", () => {
    expect(html(<InlineAlert />)).toBe("");
    expect(html(<InlineAlert tone="error">{null}</InlineAlert>)).toBe("");
    expect(html(<InlineAlert>{false}</InlineAlert>)).toBe("");
  });

  it("is an alert for errors and a status otherwise", () => {
    expect(html(<InlineAlert tone="error">Broken</InlineAlert>)).toContain('role="alert"');
    expect(html(<InlineAlert tone="ok">Done</InlineAlert>)).toContain('role="status"');
    expect(html(<InlineAlert tone="warn">Careful</InlineAlert>)).toContain('role="status"');
    expect(html(<InlineAlert tone="info">Note</InlineAlert>)).toContain("ui-alert--info");
  });

  it("shows a Dismiss button only when it can be dismissed", () => {
    expect(html(<InlineAlert>Broken</InlineAlert>)).not.toContain("Dismiss");
    expect(html(<InlineAlert onDismiss={() => {}}>Broken</InlineAlert>)).toContain('aria-label="Dismiss"');
  });
});

describe("Field", () => {
  const render = (props) =>
    html(
      <Field label="Width (mm)" {...props}>
        <input type="number" />
      </Field>
    );

  it("keeps the label text exact: Required sits outside the label", () => {
    const out = render({ required: true });
    expect(out).toContain(">Width (mm)</label>");
    expect(out).toMatch(/<\/label><span class="ui-req">Required<\/span>/);
    expect(out).toContain('aria-required="true"');
  });

  it("links the label to the control by id", () => {
    const out = render({ id: "w" });
    expect(out).toContain('for="w"');
    expect(out).toContain('id="w"');
  });

  it("links an error and a help text to the control and marks it invalid", () => {
    const out = render({ id: "w", help: "Between 5 and 100", error: "Too wide" });
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="w-help w-error"');
    expect(out).toContain('id="w-error"');
    expect(out).toContain("Too wide");
    expect(out).toContain("Between 5 and 100");
  });

  it("is not invalid and has no description when there is nothing to say", () => {
    const out = render({ id: "w" });
    expect(out).not.toContain("aria-invalid");
    expect(out).not.toContain("aria-describedby");
  });

  it("passes the control props to a render function", () => {
    const out = html(
      <Field label="Name" id="n" error="Required">
        {(p) => <input {...p} data-wrapped="yes" />}
      </Field>
    );
    expect(out).toContain('data-wrapped="yes"');
    expect(out).toContain('aria-invalid="true"');
  });
});

describe("Input, Select and Textarea", () => {
  it("use the kit's classes and no inline layout", () => {
    const out = html(
      <>
        <Input label="Name" value="" onChange={() => {}} />
        <Select
          label="Category"
          value="Camera"
          options={[{ value: "Camera", label: "Camera" }, "Lens"]}
          onChange={() => {}}
        />
        <Textarea label="Notes" value="" onChange={() => {}} />
      </>
    );
    expect(out).toContain('class="ui-input"');
    expect(out).toContain('class="ui-select"');
    expect(out).toContain('class="ui-textarea"');
    expect(out).toContain('<option value="Lens">Lens</option>');
    expect(out).not.toContain("style=");
  });

  it("keep their label exact, and wire helper text and error to the control", () => {
    const out = html(
      <Input label="Brand" value="" onChange={() => {}} helperText="Shown on stickers" error="Needed" />
    );
    expect(out).toContain(">Brand</label>");
    expect(out).toContain("Shown on stickers");
    expect(out).toContain("Needed");
    expect(out).toContain('aria-invalid="true"');
    expect(out).toMatch(/aria-describedby="[^"]+-help [^"]+-error"/);
  });

  it("put an icon inside the input's wrapper, hidden from assistive technology", () => {
    const out = html(<Input label="Search" value="" onChange={() => {}} leftIcon={<Plus />} />);
    expect(out).toContain("ui-input-wrap--left");
    expect(out).toContain("ui-input-icon--left");
  });
});

describe("Menu", () => {
  it("mounts no items while it is closed, and announces itself as a menu button", () => {
    const out = html(<Menu label="More" items={[{ id: "a", label: "Export", onSelect: () => {} }]} />);
    expect(out).not.toContain('role="menuitem"');
    expect(out).not.toContain('role="menu"');
    expect(out).toContain('aria-haspopup="menu"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain("More");
  });
});

describe("Tabs and SegmentedControl", () => {
  it("Tabs renders toggle buttons with aria-pressed and counts", () => {
    const out = html(
      <Tabs
        ariaLabel="Saved views"
        value="all"
        onChange={() => {}}
        items={[
          { id: "all", label: "All", count: 12 },
          { id: "unprinted", label: "Not printed", count: 3 },
        ]}
      />
    );
    expect(out).toContain('aria-label="Saved views"');
    expect(out).toMatch(/aria-pressed="true"[^>]*>All<span class="ui-n">12<\/span>/);
    expect(out).toMatch(/aria-pressed="false"[^>]*>Not printed/);
  });

  it("SegmentedControl marks the selected option", () => {
    const out = html(
      <SegmentedControl
        ariaLabel="Code type"
        value="qr"
        onChange={() => {}}
        items={[
          { id: "qr", label: "QR" },
          { id: "barcode", label: "Barcode" },
        ]}
      />
    );
    expect(out).toContain("ui-seg");
    expect(out).toMatch(/aria-pressed="true"[^>]*>QR/);
    expect(out).toMatch(/aria-pressed="false"[^>]*>Barcode/);
  });
});

describe("QuantityStepper", () => {
  it("names its buttons and input after what is counted", () => {
    const out = html(<QuantityStepper value={3} onChange={() => {}} label="Sony A7" />);
    expect(out).toContain('aria-label="Decrease quantity of Sony A7"');
    expect(out).toContain('aria-label="Increase quantity of Sony A7"');
    expect(out).toContain('aria-label="Quantity of Sony A7"');
    expect(out).toContain('inputMode="numeric"');
    expect(out).toContain('value="3"');
  });

  it("gives both buttons the stepper class, so the legacy button rules leave their look to the stepper", () => {
    const markup = html(<QuantityStepper value={5} min={1} max={5} onChange={() => {}} />);
    expect(markup.match(/class="ui-qty-btn"/g)).toHaveLength(2);
  });

  it("styles aria-disabled stepper buttons like disabled ones, with the cursor, hover and fade rules", () => {
    expect(COMPONENT_CSS).toContain('.ui-qty>button[aria-disabled="true"]{');
    expect(COMPONENT_CSS).toContain('.ui-qty>button:not(:disabled):not([aria-disabled="true"]){cursor:pointer}');
    expect(COMPONENT_CSS).toContain("cursor:not-allowed;opacity:.55}");
  });

  it("marks decrease at the minimum and increase at the maximum as aria-disabled, and keeps them focusable", () => {
    // A native disabled button drops keyboard focus at its limit, so the limit is marked with aria-disabled.
    const atMin = html(<QuantityStepper value={1} min={1} max={5} onChange={() => {}} />);
    expect(atMin).toMatch(
      /<button[^>]*aria-disabled="true"[^>]*aria-label="Decrease quantity"|<button[^>]*aria-label="Decrease quantity"[^>]*aria-disabled="true"/
    );
    expect(atMin).not.toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Decrease quantity"|<button[^>]*aria-label="Decrease quantity"[^>]*disabled=""/
    );
    const atMax = html(<QuantityStepper value={5} min={1} max={5} onChange={() => {}} />);
    expect(atMax).toMatch(
      /aria-label="Increase quantity"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Increase quantity"/
    );
    expect(atMax).not.toMatch(
      /aria-label="Increase quantity"[^>]*disabled=""|disabled=""[^>]*aria-label="Increase quantity"/
    );
  });
});

describe("Skeleton and EmptyState", () => {
  it("Skeleton hides its rows and announces Loading once", () => {
    const out = html(<Skeleton count={3} />);
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-busy="true"');
    expect(out.match(/class="ui-skeleton"/g)).toHaveLength(3);
    expect(out.match(/aria-hidden="true"/g)).toHaveLength(3);
    expect(out).toContain("Loading");
  });

  it("EmptyState shows the title, the explanation and the actions", () => {
    const out = html(
      <EmptyState title="Nothing queued" icon={Plus} actions={<button type="button">Open Library</button>}>
        Add items from the Library.
      </EmptyState>
    );
    expect(out).toContain("Nothing queued");
    expect(out).toContain("Add items from the Library.");
    expect(out).toContain("Open Library");
    expect(out).toContain("<svg");
  });
});

// The tag of the button whose label is given, so its disabled state can be read on its own.
const buttonOpenTag = (markup, label) => {
  const at = markup.indexOf(label);
  const open = markup.lastIndexOf("<button", at);
  return markup.slice(open, markup.indexOf(">", open) + 1);
};

describe("ConfirmDialog", () => {
  const dialog = (confirmDisabled) =>
    html(
      <ConfirmDialog
        isOpen
        onClose={() => {}}
        onConfirm={() => {}}
        title="Replace all local data?"
        message="Replaces data."
        confirmText="Replace all data"
        cancelText="Keep local data"
        confirmDisabled={confirmDisabled}
      >
        <label className="ui-check">
          <input type="checkbox" />
          <span>I understand the safety snapshot.</span>
        </label>
      </ConfirmDialog>
    );

  it("keeps the confirm button disabled while the acknowledgement is not given, and never disables cancel", () => {
    const markup = dialog(true);
    expect(buttonOpenTag(markup, "Replace all data")).toContain('disabled=""');
    expect(buttonOpenTag(markup, "Keep local data")).not.toContain("disabled");
    expect(markup).toContain("I understand the safety snapshot.");
  });

  it("enables the confirm button once confirmDisabled is false", () => {
    expect(buttonOpenTag(dialog(false), "Replace all data")).not.toContain("disabled");
  });
});
