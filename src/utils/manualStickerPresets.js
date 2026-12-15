// Suggested designs use only the existing approved template IDs. Examples never mint inventory or location IDs.
const preset = (id, label, badge, templateId, exampleTitle, exampleCode, description) =>
  Object.freeze({ id, label, badge, templateId, exampleTitle, exampleCode, description });

export const MANUAL_STICKER_GROUPS = Object.freeze({
  location: Object.freeze([
    preset("rack", "Rack header", "RACK", "t4", "CAMERA RACK A", "LOC-RACK-A", "Large rack identification."),
    preset("shelf", "Shelf label", "SHELF", "t3", "LENSES · SHELF 02", "LOC-A-S02", "Identify a shelf within a rack."),
    preset(
      "bin",
      "Bin / drawer",
      "BIN",
      "t2x",
      "CAMERA ADAPTERS",
      "LOC-A-S02-B01",
      "Identify small parts and accessories storage."
    ),
    preset(
      "zone",
      "Room / storage zone",
      "ZONE",
      "t4",
      "BATTERY CHARGING",
      "LOC-ZONE-01",
      "Identify a room, work area or storage zone."
    ),
    preset(
      "slot",
      "Equipment position",
      "SLOT",
      "t2l",
      "SONY FX3 SLOT 01",
      "LOC-A-S02-P01",
      "Mark a permanent position without using the equipment SKU."
    ),
    preset(
      "warehouse",
      "Warehouse / branch",
      "WAREHOUSE",
      "t4",
      "BOUDHA WAREHOUSE",
      "LOC-WH-01",
      "Identify a storage site without creating a branch."
    ),
    preset("aisle", "Aisle / row", "AISLE", "t4", "AISLE A", "LOC-WH01-AISLE-A", "Identify a row of racks."),
    preset(
      "station",
      "Workstation",
      "STATION",
      "t3",
      "EQUIPMENT CHECK STATION",
      "LOC-STATION-01",
      "Mark preparation and inspection areas."
    ),
  ]),
  other: Object.freeze([
    preset(
      "case",
      "Case / flight case",
      "CASE",
      "t4",
      "CAMERA CASE 01",
      "CASE-001",
      "Identify a transport case independently of its equipment."
    ),
    preset(
      "kit",
      "Kit / accessory pouch",
      "KIT",
      "t3",
      "FOLLOW FOCUS KIT",
      "KIT-001",
      "Identify grouped accessories and pouches."
    ),
    preset(
      "ready",
      "Ready for rental",
      "READY",
      "t2x",
      "READY FOR RENTAL",
      "OPS-READY-001",
      "A visual workflow marker, not a live rental status."
    ),
    preset(
      "return",
      "Returned / inspection",
      "RETURN",
      "t2x",
      "RETURNED · CHECK FIRST",
      "OPS-RETURN-001",
      "Mark gear awaiting inspection."
    ),
    preset(
      "repair",
      "Repair / quarantine",
      "REPAIR",
      "t3",
      "DO NOT RENT · REPAIR",
      "OPS-REPAIR-001",
      "Flag equipment that needs attention; update Rental OS separately."
    ),
    preset(
      "charging",
      "Battery / charging",
      "CHARGING",
      "t2x",
      "CHARGE BEFORE USE",
      "OPS-CHARGE-001",
      "Identify charging tasks and battery stations."
    ),
    preset(
      "fragile",
      "Handling / warning",
      "FRAGILE",
      "t3",
      "FRAGILE · HANDLE WITH CARE",
      "WARN-001",
      "Handling reminders for transport and storage."
    ),
    preset(
      "property",
      "Company property",
      "PROPERTY",
      "t2l",
      "PROPERTY OF BABIN RENTALS",
      "PROP-001",
      "Ownership stickers for non-rental property."
    ),
    preset(
      "return-to",
      "Lost and found / return to",
      "RETURN TO",
      "t3",
      "IF FOUND RETURN TO BABIN RENTALS",
      "CONTACT-001",
      "Company contact and return reminders."
    ),
    preset(
      "cleaning",
      "Operations · cleaning required",
      "CLEANING",
      "t3",
      "CLEAN BEFORE NEXT RENTAL",
      "OPS-CLEAN-001",
      "Visual cleaning reminder."
    ),
    preset(
      "qc",
      "Operations · QC passed",
      "QC PASSED",
      "tq",
      "QC PASSED",
      "OPS-QC-001",
      "Preparation tag with signature and date lines."
    ),
    preset(
      "incomplete",
      "Operations · incomplete kit",
      "INCOMPLETE",
      "t3",
      "ACCESSORIES MISSING",
      "OPS-MISSING-001",
      "Flag an incomplete equipment set."
    ),
    preset(
      "upright",
      "Transport · this side up",
      "THIS SIDE UP",
      "t3",
      "THIS SIDE UP",
      "WARN-UP-001",
      "Handling reminder for upright transport."
    ),
    preset(
      "dry",
      "Transport · keep dry",
      "KEEP DRY",
      "t3",
      "PROTECT FROM WATER",
      "WARN-DRY-001",
      "Protect equipment from moisture."
    ),
    preset(
      "case-count",
      "Transport · numbered cases",
      "CASE",
      "t4",
      "CASE 01 OF 05",
      "CASE-SET-01",
      "Identify a case in a transport group."
    ),
    preset(
      "contents",
      "Transport · kit contents",
      "CONTENTS",
      "t4",
      "CHECK KIT CONTENTS",
      "KIT-CHECK-001",
      "Reminder to review the separate contents list."
    ),
    preset(
      "heavy",
      "Transport · heavy equipment",
      "HEAVY",
      "t4",
      "HEAVY EQUIPMENT",
      "WARN-LIFT-001",
      "Handling reminder; use appropriate lifting precautions."
    ),
    preset(
      "charged",
      "Technical · fully charged",
      "CHARGED",
      "t2x",
      "FULLY CHARGED",
      "TECH-FULL-001",
      "Physical battery status marker."
    ),
    preset(
      "discharged",
      "Technical · discharged",
      "DISCHARGED",
      "t2x",
      "CHARGE BEFORE USE",
      "TECH-EMPTY-001",
      "Physical battery status marker."
    ),
    preset(
      "voltage",
      "Technical · power identification",
      "POWER",
      "t2x",
      "VERIFY RATED VOLTAGE",
      "TECH-POWER-001",
      "Enter only the actual equipment voltage; verify its rating."
    ),
    preset(
      "media",
      "Technical · do not format",
      "DO NOT FORMAT",
      "t3",
      "MEDIA CONTAINS DATA",
      "TECH-MEDIA-001",
      "Protect recorded footage."
    ),
    preset(
      "firmware",
      "Technical · firmware record",
      "FIRMWARE",
      "t3",
      "FIRMWARE VERSION",
      "TECH-FW-001",
      "Add the actual version in the label text."
    ),
    preset(
      "service",
      "Technical · service due",
      "SERVICE",
      "t3",
      "SERVICE DUE",
      "TECH-SERVICE-001",
      "Add the actual maintenance date in the label text."
    ),
    preset(
      "booking",
      "Branding · book now",
      "BOOK NOW",
      "t3",
      "BOOK AT BABINRENTALS.COM",
      "BR-BOOK-001",
      "Website text; QR is an internal code until a separate marketing QR mode is implemented."
    ),
    preset(
      "social",
      "Branding · follow us",
      "FOLLOW US",
      "t3",
      "FOLLOW BABIN RENTALS",
      "BR-SOCIAL-001",
      "Social contact text; no unverified social QR link."
    ),
    preset(
      "contact",
      "Branding · contact us",
      "CONTACT US",
      "t3",
      "CONTACT BABIN RENTALS",
      "BR-CONTACT-001",
      "Contact text; no unverified WhatsApp QR link."
    ),
    preset(
      "brand",
      "Branding · company logo",
      "BABIN RENTALS",
      "t2l",
      "BABIN RENTALS",
      "BR-LOGO-001",
      "Company identity sticker."
    ),
  ]),
});

export function manualStickerPreset(id) {
  return (
    Object.values(MANUAL_STICKER_GROUPS)
      .flat()
      .find((entry) => entry.id === id) || null
  );
}
