// Suggested designs use only the existing approved template IDs. Examples never mint inventory or location IDs.
const preset = (id, label, badge, templateId, exampleTitle, exampleCode, description) =>
  Object.freeze({ id, label, badge, templateId, exampleTitle, exampleCode, description });

export const MANUAL_STICKER_GROUPS = Object.freeze({
  location: Object.freeze([
    preset("rack", "Rack header", "RACK", "t4", "CAMERA RACK A", "LOC-RACK-A", "Large rack identification."),
    preset("shelf", "Shelf label", "SHELF", "t3", "LENSES · SHELF 02", "LOC-A-S02", "Identify a shelf within a rack."),
    preset("bin", "Bin / drawer", "BIN", "t2x", "CAMERA ADAPTERS", "LOC-A-S02-B01", "Identify small parts and accessories storage."),
    preset("zone", "Room / storage zone", "ZONE", "t4", "BATTERY CHARGING", "LOC-ZONE-01", "Identify a room, work area or storage zone."),
    preset("slot", "Equipment position", "SLOT", "t2l", "SONY FX3 SLOT 01", "LOC-A-S02-P01", "Mark a permanent position without using the equipment SKU."),
  ]),
  other: Object.freeze([
    preset("case", "Case / flight case", "CASE", "t4", "CAMERA CASE 01", "CASE-001", "Identify a transport case independently of its equipment."),
    preset("kit", "Kit / accessory pouch", "KIT", "t3", "FOLLOW FOCUS KIT", "KIT-001", "Identify grouped accessories and pouches."),
    preset("ready", "Ready for rental", "READY", "t2x", "READY FOR RENTAL", "OPS-READY-001", "A visual workflow marker, not a live rental status."),
    preset("return", "Returned / inspection", "RETURN", "t2x", "RETURNED · CHECK FIRST", "OPS-RETURN-001", "Mark gear awaiting inspection."),
    preset("repair", "Repair / quarantine", "REPAIR", "t3", "DO NOT RENT · REPAIR", "OPS-REPAIR-001", "Flag equipment that needs attention; update Rental OS separately."),
    preset("charging", "Battery / charging", "CHARGING", "t2x", "CHARGE BEFORE USE", "OPS-CHARGE-001", "Identify charging tasks and battery stations."),
    preset("fragile", "Handling / warning", "FRAGILE", "t3", "FRAGILE · HANDLE WITH CARE", "WARN-001", "Handling reminders for transport and storage."),
    preset("property", "Company property", "PROPERTY", "t2l", "PROPERTY OF BABIN RENTALS", "PROP-001", "Ownership stickers for non-rental property."),
    preset("return-to", "Lost and found / return to", "RETURN TO", "t3", "IF FOUND RETURN TO BABIN RENTALS", "CONTACT-001", "Company contact and return reminders."),
  ]),
});

export function manualStickerPreset(id) {
  return Object.values(MANUAL_STICKER_GROUPS)
    .flat()
    .find((entry) => entry.id === id) || null;
}
