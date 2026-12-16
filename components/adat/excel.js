// Le même tableau à l'écran, dans le presse-papiers et dans Excel.
// Une colonne : { label, type: "text" | "date" | "eur", width (px), value(ligne), fill?(ligne) → couleur }.
// tone(ligne) → "bad" | "warn" | undefined colore toute la ligne.

const INK = "#1D1D1F", HEAD = "#EEF5EB", HEAD_INK = "#2F5B27", LINE = "#E6EAE3";
const TONES = { bad: "#FDF0EF", warn: "#FFF8E1" };

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const toDate = (v) => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? d : null; };

// ─── Presse-papiers ───────────────────────────────────────────
const frNumber = (n) => n.toFixed(2).replace(".", ",");
const plain = (col, row) => {
  const v = col.value(row);
  if (col.type === "date") return toDate(v)?.toLocaleDateString("fr-FR") ?? "";
  if (col.type === "eur") return frNumber(parseFloat(v) || 0);
  return String(v ?? "");
};

const FORMATS = {
  text: "mso-number-format:'\\@';",
  date: "mso-number-format:'dd\\/mm\\/yyyy';text-align:left;",
  eur: "mso-number-format:'\\#\\,\\#\\#0\\.00\\ \\0022€\\0022';text-align:right;",
};

export function tableHtml(cols, rows, tone, head = true) {
  const base = `font-family:Calibri,Arial,sans-serif;font-size:11pt;padding:5px 10px;border-bottom:.5pt solid ${LINE};white-space:nowrap;vertical-align:middle;`;
  const th = cols.map((c) => `<td width="${c.width}" bgcolor="${HEAD}" style="${base}background:${HEAD};color:${HEAD_INK};font-weight:bold;${c.type === "eur" ? "text-align:right;" : ""}">${esc(c.label)}</td>`).join("");
  const body = rows.map((r) => {
    const line = TONES[tone?.(r)];
    return `<tr height="24">${cols.map((c) => {
      const bg = c.fill?.(r) || line;
      const num = c.type === "eur" ? ` x:num="${parseFloat(c.value(r)) || 0}"` : "";
      return `<td${num}${bg ? ` bgcolor="${bg}"` : ""} style="${base}color:${INK};${bg ? `background:${bg};` : ""}${FORMATS[c.type]}">${esc(plain(c, r))}</td>`;
    }).join("")}</tr>`;
  }).join("");
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table cellspacing="0" style="border-collapse:collapse">${head ? `<tr height="28">${th}</tr>` : ""}${body}</table></body></html>`;
}

const tsvCell = (s) => s.replace(/[\t\r\n]+/g, " ");
export const tableText = (cols, rows, head = true) =>
  [...(head ? [cols.map((c) => c.label)] : []), ...rows.map((r) => cols.map((c) => tsvCell(plain(c, r))))].map((l) => l.join("\t")).join("\r\n");

// L'évènement « copy » transmet le HTML tel quel ; l'API clipboard, elle, en retire les formats Excel.
export function copyRich(html, text) {
  let done = false;
  const onCopy = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData.setData("text/html", html);
    e.clipboardData.setData("text/plain", text);
    done = true;
  };
  document.addEventListener("copy", onCopy, true);
  try { document.execCommand("copy"); } finally { document.removeEventListener("copy", onCopy, true); }
  return done ? Promise.resolve() : navigator.clipboard.writeText(text);
}

// ─── Fichier .xlsx ────────────────────────────────────────────
const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

// Archive zip sans compression : suffisant pour un classeur
function zip(files) {
  const enc = new TextEncoder();
  const parts = [], dir = [];
  let at = 0;
  const num = (list) => {
    const b = new DataView(new ArrayBuffer(list.reduce((s, [size]) => s + size, 0)));
    let o = 0;
    for (const [size, v] of list) { if (size === 2) b.setUint16(o, v, true); else b.setUint32(o, v, true); o += size; }
    return new Uint8Array(b.buffer);
  };
  for (const [path, content] of files) {
    const name = enc.encode(path), data = enc.encode(content);
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    parts.push(num([[4, 0x04034b50], ...common]), name, data);
    dir.push(num([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), name);
    at += 30 + name.length + data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0);
  return new Blob([...parts, ...dir, num([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

const colName = (i) => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
// caractères de contrôle interdits en XML
const xml = (v) => esc(String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""));

export function xlsxBlob(cols, rows, tone, sheet = "Ventes") {
  const fills = [], styles = [];
  const fillId = (hex) => { if (!hex) return 0; if (!fills.includes(hex)) fills.push(hex); return fills.indexOf(hex) + 2; };
  const style = (type, bg, head) => {
    const fmt = head || type === "text" ? 49 : type === "date" ? 165 : 164;
    const s = `<xf numFmtId="${fmt}" fontId="${head ? 1 : 0}" fillId="${fillId(bg)}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${type === "eur" ? ' horizontal="right"' : type === "date" ? ' horizontal="left"' : ""}/></xf>`;
    if (!styles.includes(s)) styles.push(s);
    return styles.indexOf(s) + 1;
  };
  const text = (ref, s, v) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;

  const head = cols.map((c, i) => text(`${colName(i)}1`, style(c.type, HEAD, true), c.label)).join("");
  const body = rows.map((r, n) => `<row r="${n + 2}" ht="20" customHeight="1">${cols.map((c, i) => {
    const ref = `${colName(i)}${n + 2}`;
    const s = style(c.type, c.fill?.(r) || TONES[tone?.(r)]);
    const v = c.value(r);
    if (c.type === "eur") return `<c r="${ref}" s="${s}"><v>${parseFloat(v) || 0}</v></c>`;
    const d = c.type === "date" && toDate(v);
    if (d) return `<c r="${ref}" s="${s}"><v>${Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5)}</v></c>`;
    return c.type === "date" || v == null || v === "" ? `<c r="${ref}" s="${s}"/>` : text(ref, s, v);
  }).join("")}</row>`).join("");

  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const M = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const P = "http://schemas.openxmlformats.org/package/2006";
  const argb = (hex) => `FF${hex.slice(1)}`;
  const last = `${colName(cols.length - 1)}${rows.length + 1}`;
  return zip([
    ["[Content_Types].xml", `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
    ["_rels/.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${X}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${xml(sheet).replace(/[\\/?*[\]:]/g, " ").slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/worksheets/sheet1.xml", `${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.round(c.width / 6.5)}" customWidth="1"/>`).join("")}</cols><sheetData><row r="1" ht="24" customHeight="1">${head}</row>${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`],
    ["xl/styles.xml", `${X}<styleSheet xmlns="${M}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><color rgb="${argb(INK)}"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="${argb(HEAD_INK)}"/><name val="Calibri"/></font></fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map((f) => `<fill><patternFill patternType="solid"><fgColor rgb="${argb(f)}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="${argb(LINE)}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${styles.join("")}</cellXfs></styleSheet>`],
  ]);
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
