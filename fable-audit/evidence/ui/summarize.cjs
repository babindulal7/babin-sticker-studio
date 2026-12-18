const r = require("./audit-ui-report.json");
console.log("=== META ===", r.meta);
console.log("=== INVENTORY ===", JSON.stringify(r.inventory, null, 2));
console.log("=== DASHBOARD PRINT CHECK ===", JSON.stringify(r.dashboardPrintCheck));
console.log("=== SETTINGS TAB CHECK ===", JSON.stringify(r.settingsTabCheck));
console.log("=== PR92 DIFFS ===", JSON.stringify(r.pr92Diffs, null, 2));
console.log("=== ERRORS ===", JSON.stringify(r.errors, null, 2));
console.log("=== KEYBOARD SHORTCUTS ===", JSON.stringify(r.keyboard.shortcuts, null, 2));
console.log(
  "=== TAB STOPS ===\n" +
    r.keyboard.tabStops
      .map((t, i) => `${i + 1}: <${t.tag}> "${t.label}" outline=${t.outlineWidth}/${t.outlineStyle} fv=${t.focusVisible}`)
      .join("\n")
);
console.log(
  "=== COLLAPSED RAIL ===",
  JSON.stringify(
    Object.fromEntries(
      Object.entries(r.collapsedRail).map(([k, v]) => [
        k,
        {
          app: v.metrics.app,
          side: v.metrics.side,
          ov: v.overflowers.length,
          docOv: v.extras.docOverflowX,
          navClipped: v.extras.navLabelsClipped,
        },
      ])
    )
  )
);
console.log("=== RESPONSIVE SUMMARY ===");
for (const [vp, screens] of Object.entries(r.responsive)) {
  for (const [sc, d] of Object.entries(screens)) {
    if (sc === "settings") {
      const tr = d.tabRects;
      const wrapped = new Set(tr.tabs.map((t) => t.y)).size > 1;
      console.log(
        `${vp} settings: orient=${tr.orientation} scrollW/clientW=${tr.listScrollW}/${tr.listClientW} wrapped=${wrapped} dialog=${Math.round(d.dialogRect.width)}x${Math.round(d.dialogRect.height)} tabs=${tr.tabs.map((t) => `${t.label}(${t.w}x${t.h}@${t.x},${t.y})`).join(",")}`
      );
      continue;
    }
    const e = d.extras;
    const flags = [];
    if (e.docOverflowX > 0) flags.push(`docOv=${e.docOverflowX}`);
    if (e.appOverflowX > 0) flags.push(`appOv=${e.appOverflowX}`);
    if (e.mainOverflowX > 0) flags.push(`mainOv=${e.mainOverflowX}`);
    if (e.headerOverflow) flags.push("hdrOv");
    if (e.headerClipped.length) flags.push(`hdrClip=${JSON.stringify(e.headerClipped)}`);
    if (e.navLabelsClipped.length) flags.push(`navClip=${JSON.stringify(e.navLabelsClipped)}`);
    if (d.overflowers.length)
      flags.push(
        `ov=${d.overflowers.length}(${d.overflowers
          .slice(0, 6)
          .map((o) => `${o.tag}.${(o.cls || "").split(" ")[0]}:${o.kind}[${o.left}..${o.right}/${o.scrollW}>${o.clientW}]`)
          .join(",")})`
      );
    if (e.navCount !== 1 || e.mainCount !== 1 || e.h1Count !== 1)
      flags.push(`landmarks(n=${e.navCount},m=${e.mainCount},h1=${e.h1Count})`);
    console.log(
      `${vp} ${sc} [nav=${d.metrics.app.nav}, side=${d.metrics.side?.w}x${d.metrics.side?.h}, hdr=${d.metrics.header?.h}, via=${d.via || "-"}]: ${flags.length ? flags.join(" | ") : "OK"}`
    );
  }
}
console.log("=== CONTRAST FAILURES ===");
for (const [k, list] of Object.entries(r.contrast)) {
  const fails = list.filter((x) => !x.passAA);
  console.log(
    `${k}: ${list.length} checked, ${fails.length} FAIL`,
    fails.map((f) => `${f.key}(${f.ratio}:1 ${f.fg} on ${f.bg} "${f.text}")`)
  );
}
console.log("=== CONTRAST ALL ===");
for (const [k, list] of Object.entries(r.contrast)) {
  console.log(k, list.map((x) => `${x.key}:${x.ratio}`).join(", "));
}
console.log("=== TARGETS < 44x44 ===");
for (const [k, list] of Object.entries(r.targets)) {
  console.log(`${k}: ${list.length} under 44x44`, list.map((x) => `${x.tag}:"${x.name}"(${x.w}x${x.h})`));
}
