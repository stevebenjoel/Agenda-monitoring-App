import PDFDocument from "pdfkit";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { percent, movement } from "./editions.mjs";

const green = "0A493E",
  teal = "127666",
  ink = "153B35",
  muted = "41615D",
  gold = "EFC777",
  cream = "F6F8F4";
const range = (d) => d.base + "–" + d.year;
const line = (d) => "AGENDA 2063 MONITOR     /     RESEARCH LIBRARY";
const edition = (d) =>
  "Edition " +
  d.edition +
  "   ·   " +
  d.created.slice(0, 10) +
  "   ·   WDI snapshot " +
  d.snapshot;
const source = (r) => r.publisher + "   ·   " + r.code + "   ·   " + r.updated;
const coverage = (r) => r.count + " of " + r.total + " reporting";
const label = (d) =>
  d.single ? "Population share" : "Median population share";
export function pdf(d) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: {
      Title: d.title,
      Author: "Agenda 2063 Monitor",
      CreationDate: new Date(d.created),
    },
  });
  const chunks = [];
  const result = new Promise((resolve, reject) => {
    doc.on("data", (b) => chunks.push(b));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const text = (
    s,
    x,
    y,
    size = 11,
    color = ink,
    width = 503,
    font = "Helvetica",
    align = "left",
    extra = {},
  ) => {
    doc
      .fillColor("#" + color)
      .font(font)
      .fontSize(size)
      .text(s, x, y, { width, align, lineGap: 2, ...extra });
  };
  const rule = (y) =>
    doc
      .moveTo(46, y)
      .lineTo(549, y)
      .strokeColor("#C7D9D2")
      .lineWidth(0.7)
      .stroke();
  const footer = (n) => {
    rule(786);
    text(
      "Independent research   /   Agenda 2063 Monitor",
      46,
      801,
      9,
      muted,
      310,
    );
    text(n + "   /   2", 440, 801, 9, muted, 109, "Helvetica", "right");
  };
  doc.rect(0, 0, 596, 216).fill("#" + green);
  text(line(d), 46, 36, 10, gold, 500, "Helvetica-Bold");
  text(d.geography, 46, 74, 31, "FFFFFF", 506, "Times-Bold");
  text(d.topic + "   /   " + range(d), 46, 126, 18, "FFFFFF");
  text(edition(d), 46, 178, 10, "D2E8DE");
  text("Key finding", 46, 247, 19, green, 500, "Times-Bold");
  text(d.finding, 46, 278, 14, ink);
  const cols = [46, 243, 339, 455],
    sizes = [190, 82, 99, 94];
  const row = (values, y, header = false) =>
    values.forEach((v, i) =>
      text(
        v,
        cols[i],
        y,
        header ? 9 : 11,
        header ? muted : ink,
        sizes[i],
        header ? "Helvetica" : "Helvetica-Bold",
        i ? "right" : "left",
      ),
    );
  row(["Indicator", String(d.year), "Change", "Reporting"], 354, true);
  d.indicators.forEach((r, i) => {
    const top = 374 + 45 * i;
    rule(top);
    row(
      [r.name, percent(r.level), movement(r.change), r.count + " / " + r.total],
      top + 15,
    );
  });
  rule(374 + 45 * d.indicators.length);
  const y = 407 + 45 * d.indicators.length;
  text("How to read the figures", 46, y, 18, green, 500, "Times-Bold");
  text(d.method + " " + d.limitations, 46, y + 30, 11, muted);
  text("Source", 46, 706, 12, green, 500, "Helvetica-Bold");
  text(
    "World Bank, World Development Indicators (WDI). Source links, series codes and reporting counts appear on the next page.",
    46,
    728,
    10,
    muted,
  );
  footer(1);
  doc.addPage();
  text(line(d), 46, 36, 10, teal, 500, "Helvetica-Bold");
  text("Annual observations", 46, 65, 26, green, 500, "Times-Bold");
  text(
    d.geography + "   ·   " + range(d) + "   ·   " + label(d) + " (%)",
    46,
    106,
    11,
    muted,
  );
  d.indicators.forEach((r, i) => {
    const top = 140 + 207 * i;
    rule(top);
    text(r.name, 46, top + 12, 16, green, 500, "Times-Bold");
    text(r.definition, 46, top + 37, 10, ink);
    const step = Math.min(94, 503 / r.points.length);
    for (const [j, p] of r.points.entries()) {
      const x = 46 + step * j;
      const h = (p.level ?? 0) * 0.45;
      if (p.level !== null)
        doc
          .rect(x + step * 0.24, top + 114 - h, step * 0.52, h)
          .fill("#" + teal);
      text(
        p.level === null ? "—" : p.level.toFixed(1),
        x,
        top + 118,
        9,
        ink,
        step,
        "Helvetica-Bold",
        "center",
      );
      text(String(p.year), x, top + 131, 8, muted, step, "Helvetica", "center");
      text(
        p.count + "/" + r.total,
        x,
        top + 143,
        8,
        muted,
        step,
        "Helvetica",
        "center",
      );
    }
    text(source(r), 46, top + 161, 9, teal, 503, "Helvetica", "left", {
      link: r.url,
      underline: true,
    });
    text(
      "Paired countries " +
        r.paired +
        "    /    Gap " +
        (r.gap === null ? "unavailable" : r.gap.toFixed(1) + " pp"),
      46,
      top + 178,
      9,
      muted,
    );
  });
  text(
    "Bars use a 0–100% scale. Each fraction shows the number reporting out of those eligible.",
    46,
    763,
    9,
    muted,
  );
  footer(2);
  doc.end();
  return result;
}
export async function slides(d) {
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.title = d.title;
  deck.author = "Agenda 2063 Monitor";
  const add = (slide, s, x, y, w, h, size, opts = {}) =>
    slide.addText(s, {
      x,
      y,
      w,
      h,
      fontSize: size,
      fontFace: "Aptos",
      color: ink,
      margin: 0,
      valign: "middle",
      fit: "shrink",
      ...opts,
    });
  const page = (dark = false) => {
    const s = deck.addSlide();
    s.background = { color: dark ? green : cream };
    add(s, line(d), 0.72, 0.43, 10, 0.3, 13, {
      bold: true,
      color: dark ? gold : teal,
    });
    add(s, edition(d), 0.72, 6.78, 11.95, 0.35, 13, {
      color: dark ? "E1EFE9" : muted,
    });
    return s;
  };
  const cover = page(true);
  add(cover, d.geography, 0.72, 1.62, 11.9, 1.05, 48, {
    fontFace: "Georgia",
    bold: true,
    color: "FFFFFF",
  });
  add(cover, d.topic + "   /   " + range(d), 0.72, 2.9, 11.9, 0.68, 30, {
    color: gold,
  });
  add(cover, d.finding, 0.72, 4.35, 11.2, 1.35, 23, { color: "FFFFFF" });
  for (const r of d.indicators) {
    const s = page();
    add(s, r.name, 0.72, 0.98, 12, 0.63, 32, {
      fontFace: "Georgia",
      bold: true,
      color: green,
    });
    add(
      s,
      d.geography + "   ·   " + label(d) + " (%)",
      0.72,
      1.82,
      12,
      0.47,
      19,
    );
    if (r.points.every((p) => p.level !== null)) {
      s.addChart(
        deck.ChartType.line,
        [
          {
            name: r.name,
            labels: r.points.map((p) => String(p.year)),
            values: r.points.map((p) => p.level),
          },
        ],
        {
          x: 0.56,
          y: 2.62,
          w: 8.02,
          h: 3.27,
          showLegend: false,
          showTitle: false,
          showValue: false,
          catAxisLabelFontSize: 12,
          valAxisLabelFontSize: 12,
          catAxisLabelRotate: 0,
          valAxisMinVal: 0,
          valAxisMaxVal: 100,
          valAxisMajorUnit: 25,
          chartColors: [teal],
          lineSize: 3,
          lineDataSymbol: "circle",
          lineDataSymbolSize: 6,
          valGridLine: { color: "D0DED7", size: 1 },
        },
      );
    } else {
      const rows = [
        ["Year", "Level", "Reporting"],
        ...r.points.map((p) => [
          String(p.year),
          percent(p.level),
          p.count + " / " + r.total,
        ]),
      ];
      s.addTable(rows, {
        x: 0.72,
        y: 2.43,
        w: 7.4,
        h: 3.38,
        fontSize: 12,
        color: ink,
        border: { color: "C8DCD4", pt: 0.5 },
        margin: 0.02,
        align: "center",
        autoPage: false,
      });
    }
    add(s, percent(r.level), 8.95, 2.58, 3.6, 0.8, 36, {
      color: green,
      bold: true,
    });
    add(s, d.year + "   /   " + coverage(r), 8.95, 3.47, 3.6, 0.51, 16, {
      color: muted,
    });
    add(s, movement(r.change), 8.95, 4.23, 3.6, 0.65, 27, {
      bold: true,
      color: teal,
    });
    add(
      s,
      range(d) + "   /   " + r.paired + " paired",
      8.95,
      5.01,
      3.6,
      0.5,
      16,
      { color: muted },
    );
    add(s, source(r), 0.72, 6.13, 12, 0.38, 13, {
      color: teal,
      hyperlink: { url: r.url },
    });
  }
  const end = page();
  add(end, "Methods and sources", 0.72, 0.98, 11.9, 0.7, 32, {
    fontFace: "Georgia",
    bold: true,
    color: green,
  });
  add(end, d.method + " " + d.limitations, 0.72, 1.9, 11.8, 1.46, 18);
  d.indicators.forEach((r, i) => {
    add(
      end,
      r.name + "   /   " + r.code,
      0.72,
      3.62 + i * 0.97,
      11.9,
      0.35,
      16,
      { bold: true, hyperlink: { url: r.url } },
    );
    add(end, r.definition, 0.72, 4 + i * 0.97, 11.9, 0.5, 14, { color: muted });
  });
  // PptxGenJS 4.0.1 declares one master per slide even for a shared master.
  const zip = await JSZip.loadAsync(
    await deck.write({ outputType: "nodebuffer" }),
  );
  const manifest = "[Content_Types].xml";
  const xml = await zip.file(manifest).async("string");
  zip.file(
    manifest,
    xml.replace(
      /<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/g,
      (entry, path) => (zip.file(path) ? entry : ""),
    ),
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
