// Generates synthetic import files (invented rental equipment only).
const fs = require("fs"), path = require("path");
const D = path.join(__dirname, "inputs");
const w = (n, s, enc) => fs.writeFileSync(path.join(D, n), enc ? Buffer.from(s, enc) : s);
const H = "Item Name,SKU,Category,Quantity,Serial Number,QR URL,Notes\n";
w("01-leading-zeros.csv", H + "Sony FX3 Body,00123,Camera,1,000456,,\nCanon RF 50mm,007,Lens,2,,,\nAputure 600d,0000,Lighting,1,0,,\n");
w("02-sku-case.csv", H + "Rode NTG5 upper,MIC-ntg5,Audio,1,,,\nRode NTG5 lower,mic-NTG5,Audio,1,,,\nRode NTG5 exact,MIC-NTG5,Audio,1,,,\n");
w("03-unicode.csv", H + "क्यामेरा सोनी एफएक्स३,NP-001,Camera,1,,,नेपाली नोट\nCafé Lumière Fresnel Ñ,NP-002,Lighting,1,,,Zoë's kit\nGimbal 🎥🔥 DJI RS3,NP-003,Other,1,,,emoji 👍\n");
w("04-quoted.csv", H + '"Lens, Sigma 24-70mm ""Art""",Q-001,Lens,1,,,"line one\nline two"\n"Tilta Cage & Rods <b>bold</b>",Q-002,Grip,1,,,"R&D; a, b"\n');
w("05-formula.csv", H + '"=HYPERLINK(""http://evil.example"",""click"")",F-001,Camera,1,,,=1+1\n+1 Diopter 138mm,F-002,Lens,1,,,+cmd|calc\n-6dB XLR Pad,F-003,Audio,1,,,-2+3\n@SUM(A1:A9),F-004,Other,1,,,@x\nNormal Monitor,=F5,Monitor,1,,,\n');
w("06-missing-required.csv", H + ",M-001,Camera,1,,,no name\nNo SKU Battery,,Battery,1,,,\n   ,   ,,,,,\nOnly Name Light,,,,,,\n,,,,,,\n");
w("07-quantities.csv", H + "Bat zero,QT-0,Battery,0,,,\nBat neg,QT-NEG,Battery,-5,,,\nBat huge,QT-HUGE,Battery,99999999999999999999,,,\nBat text,QT-TXT,Battery,abc,,,\nBat frac,QT-FRAC,Battery,2.5,,,\nBat sci,QT-SCI,Battery,1e5,,,\nBat ok,QT-OK,Battery,4,,,\nBat thousand,QT-K,Battery,\"1,000\",,,\n");
w("08-dups-in-file.csv", H + "SmallHD 702 A,DUP-1,Monitor,1,,,first\nSmallHD 702 B,DUP-1,Monitor,1,,,second\nSony FX3 changed,CAM-FX3-01,Camera,1,,,vs library\nSony FX3 changed again,cam-fx3-01,Camera,1,,,vs library dup\n");
w("09-sku-serials.csv", H + "Sony FX6,CAM-FX6,Camera,1,SN-1001,,\nSony FX6,CAM-FX6,Camera,1,SN-1002,,\nSony FX6,CAM-FX6,Camera,1,SN-1003,,\n");
w("10-urls.csv", H + "URL ok,U-OK,Cable,1,,https://shop.example/items/u-ok,\nURL http,U-HTTP,Cable,1,,http://shop.example/u,\nURL js,U-JS,Cable,1,,javascript:alert(1),\nURL bad,U-BAD,Cable,1,,not a url,\nURL long,U-LONG,Cable,1,,https://shop.example/" + "a".repeat(4000) + ",\nURL data,U-DATA,Cable,1,,data:text/html;base64,PHNjcmlwdD4=,\nURL creds,U-CRED,Cable,1,,https://user:pw@shop.example/x,\n");
w("11-bom.csv", "\uFEFF" + H + "BOM Light,BOM-1,Lighting,1,,,\n");
w("12-crlf.csv", (H + "CRLF Light,CR-1,Lighting,1,,,\nCRLF Light 2,CR-2,Lighting,1,,,\n").replace(/\n/g, "\r\n"));
w("13-semicolon.csv", (H + "Semi Light,SC-1,Lighting,1,00077,,\n").replace(/,/g, ";"));
w("14-tab.csv", (H + "Tab Light,TB-1,Lighting,1,00088,,\n").replace(/,/g, "\t"));
w("15-empty.csv", "");
w("16-header-only.csv", H);
w("17-cp1252.csv", H + "Café Lumière Fresnel,ANSI-1,Lighting,1,,,résumé\n", "latin1");
w("18-utf16le.csv", "\uFEFF" + H.replace(/,/g, "\t") + "UTF16 क्यामेरा\tU16-1\tCamera\t1\t\t\t\n", "utf16le");
w("19-unterminated-quote.csv", H + '"Broken Lens,BQ-1,Lens,1,,,\nNext Light,BQ-2,Lighting,1,,,\nThird Cam,BQ-3,Camera,1,,,\n');
w("20-ragged.csv", H + "Ragged A,RG-1,Lens,1,,,note,EXTRA,MORE\nRagged B,RG-2\n");
w("21-alt-headers.csv", "Product Name,Code,Type,Qty,Serial,Link\nAlt Camera,ALT-1,Camera,2,S1,https://shop.example/alt-1\n");
w("22-copies.csv", "Item Name,SKU,Category,Copies\nCopies ok,CP-1,Lens,3\nCopies zero,CP-2,Lens,0\nCopies neg,CP-3,Lens,-2\nCopies huge,CP-4,Lens,99999\nCopies text,CP-5,Lens,two\nCopies blank,CP-6,Lens,\nCopies 500,CP-7,Lens,500\n");
w("23-reimport-samples.csv", "Item Name,SKU\nSony FX3 Cinema Line Camera Kit,CAM-FX3-01\nSigma 24-70mm f/2.8 DG DN Art Lens (Sony E),LNS-SIG-2470\nAputure MC Pro RGB LED 8-Light Kit,LGT-APU-MC8\n");
w("24-reimport-rename.csv", "Item Name,SKU,Category,Notes\nRENAMED FX3,cam-fx3-01,Lens,\n");
w("25-long-values.csv", H + "L".repeat(600) + ",LONG-" + "9".repeat(120) + ",Lens,1,,,\n");
w("26-no-name-col.csv", "SKU,Category\nX-1,Lens\n");
w("27-whitespace.csv", H + "  Padded Lens  ,  PAD-1  ,  Lens  ,1,,,\nTab\tInside,PAD 2,Lens,1,,,\n");
// big CSVs
for (const n of [100, 1000, 5000]) {
  const cats = ["Camera", "Lens", "Lighting", "Battery", "Monitor", "Audio", "Cable"];
  let s = "Item Name,SKU,Category,Quantity,Serial Number,Notes\n";
  for (let i = 0; i < n; i++) s += `Synthetic ${cats[i % 7]} unit ${i},SYN-${String(i).padStart(5, "0")},${cats[i % 7]},1,SN${String(i).padStart(6, "0")},batch import\n`;
  w(`big-${n}.csv`, s);
}
// xlsx via worktree's xlsx
const XLSX = require("C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad/audit-main-wt/node_modules/xlsx");
const ws = XLSX.utils.aoa_to_sheet([["Item Name", "SKU", "Category", "Quantity", "Serial Number"], ["XLSX text zero", "00123", "Camera", 1, "000456"], ["XLSX numeric sku", 123, "Lens", 2, 456], ["XLSX numfmt sku", 7, "Lens", 1, ""], ["XLSX big number", 123456789012345, "Lens", 1, 1234567890123456], ["=1+1", "X-F", "Lens", 1, ""], ["XLSX date cell", "X-D", "Lens", 1, new Date(Date.UTC(2026, 0, 5))]]);
ws["B4"].z = "000"; ws["B2"].t = "s";
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Inv");
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Item Name", "SKU"], ["Second sheet item", "S2-1"]]), "Sheet2");
XLSX.writeFile(wb, path.join(D, "30-inventory.xlsx"), { cellDates: true });
const wbE = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbE, XLSX.utils.aoa_to_sheet([]), "Empty"); XLSX.writeFile(wbE, path.join(D, "31-empty.xlsx"));
fs.writeFileSync(path.join(D, "32-not-a-spreadsheet.txt"), "Item Name,SKU\nTxt,T-1\n");
fs.writeFileSync(path.join(D, "33-fake.xlsx"), "this is not a workbook");
console.log(fs.readdirSync(D).join("\n"));
