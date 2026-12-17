# Designer: quick mode, category looks, check before queueing

Status: approved by the owner on 2026-12-17. First step of the Designer work. Real style pictures and align, duplicate and hide for layers come later.

## Intent

The owner usually makes stickers for many products in one look. Today that takes several passes: the controls are nine sections in one column, "Queue all selected designs" stops when one product has no saved design, and each sticker can only be checked one at a time.

## Goals

- The controls a batch needs are in one short column. The rest is one click away.
- One press checks every selected product and queues them together.
- A look can be set once for a category, and new stickers of that category start with it.
- Undo and redo cover the whole design, not only moved layers.
- Zoom sits with the preview.

## Non-goals

- No change to label artwork, print geometry or the queue format.
- No change to what the Library prints for a category without a look.
- No general drawing tools (roadmap).

## Anti-goals

- A product's own saved design is overwritten without the user asking for it.
- A product is left out of the queue without the screen saying so.
- Setting a category look makes an identical reprint count as a different job (the print history hashes the settings, so looks are not stored in settings).

## Approaches considered

1. **Two panels, Quick and Advanced, over the same controls (picked).** Every control keeps its name and behaviour. Both panels stay mounted.
2. A separate Quick Print page. The roadmap warns against two editors.
3. Collapsible sections in one column. Smaller change, but the order problem stays, and every section has to be opened and closed.

## Design

### Right column

- Top, always visible: Products / Rack & Shelf / Other Stickers, the product (name, SKU, Previous, Next, Change equipment), then a Quick / Advanced switch. The choice is kept for the session.
- **Quick:** Style (saved style, category look), Sticker size, Appearance (colour, code type), Quantity.
- **Advanced:** QR details, Logo and text, Layers, Saved styles (versions, publish, archive), Smart sizes, Preview options (actual size, auto-fit, guides, cut marks).

### Above the preview

Undo, Redo, zoom out, the zoom value, zoom in, Fit preview. Ctrl+Z undoes; Ctrl+Shift+Z and Ctrl+Y redo. Neither acts in a text field or while a dialog is open. Changes made within half a second count as one step. History covers sizes, colour, code, logo, text size, QR details, layers and copies, and starts again for each product.

### Category look

- In Quick, under Style: "Use this look for new Camera stickers". When one is set it says so and offers "Stop using it".
- It stores the sizes and appearance, never a product's web address, copies or numbering.
- It applies to a product with no saved design, when that product is opened in the Designer or checked in a batch.
- Cables are their own category here, because they have their own suggested size.
- It is stored on its own, and is part of the backup file.

### Category look from the Library (added 2026-12-18, approved by the owner)

- "Add to queue" in the Library uses the category's look, for one row, a selection, unprinted items and the Sizes window. Quick Search and the copies of a spreadsheet import follow the same rule, because a product added both ways must find the line already queued and not print twice.
- Where the category has a look, a product gets what the Designer would give it: its own saved design first, else the look. A category without a look prints as before, also for a product with its own design.
- Sizes: the ones chosen on the row, else the design's, else the suggested one. The row's size buttons show the sizes that will print.
- The number of labels stays the Library's: one per unit owned.
- A custom layer layout is used only at its own size and never on numbered labels, as in the Designer. A product whose text does not fit the layout is refused by name, because it would stop the whole print job.
- Looks that cannot be read are off here too.

### Check and queue a batch

- With two or more products selected, the main button is "Check and add all 3 products". Under it: "Only this one" and "Print Now".
- **The look of a batch** is set by the first product designed in it. Stepping to another product shows that product in the same look. Changing it there makes it an exception with its own saved design, and the rest keep the look. A size left at the suggestion is not part of the look: each product keeps its own suggested size. A size chosen by hand is shared.
- The check screen shows every product's real sticker at each chosen size, with copies and where the design comes from. In order: the product on screen as it is, a product's own saved design, its category's look, the look of the batch.
- "Use the sizes and look on screen for all" applies them to every product for this queueing only. Saved designs stay as they are.
- A custom layer layout whose text cannot fit is refused here, because it would stop the whole print job later.
- Text that is cut short is marked on the sticker and named under it. The top of the screen says how many products need attention.
- A product that cannot be queued says why, and the button counts only the rest: "Add 2 of 3 products".
- "Edit" on a sticker opens that product in the Designer.
- Numbered and smart-size jobs are still added one product at a time, and the button says so.

### Left column

"Queue all selected designs" goes, because the main button replaces it. "Apply size & style to all" stays: it is the one that saves the look to each product.

## Left to the builder

- How many stickers are drawn at a time on the check screen, as long as the result covers every product before the add button is enabled.
