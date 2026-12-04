/**
 * Mise en page d'un devis pour l'impression et l'enregistrement en PDF (boîte d'impression du navigateur).
 * Le document est bâti à partir de la photographie de la version : il ne contient ni coût ni marge.
 */
import { t } from "@/i18n";
import { fmtDate, fmtEur, fmtNum } from "@/lib/format";
import { formatPhone } from "@/lib/contactFormat";
import type { Organization } from "@/domain/types";
import type { Quote, SnapshotLine } from "./types";

export interface PrintContext {
  org: Organization;
  /** Mentions légales du pays (country_settings) */
  reverseChargeMention: string;
  reducedVatMention: string;
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const lines = (s: string) => esc(s).replace(/\n/g, "<br>");
const qty = (n: number) => fmtNum(n, n % 1 === 0 ? 0 : 2);

const CSS = `
*{box-sizing:border-box}
body{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;font-size:10.5pt;color:#111;margin:0;padding:28px 32px;line-height:1.4}
h1{font-size:18pt;margin:0 0 2px}
h2{font-size:10.5pt;margin:20px 0 0;padding:6px 8px;background:#f1f1ee;display:flex;justify-content:space-between;gap:16px;break-after:avoid}
.muted{color:#666}.small{font-size:8.5pt}.right{text-align:right}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.head{display:flex;justify-content:space-between;gap:24px;margin-bottom:22px}
.head>div{max-width:48%}
.box{border:1px solid #ddd;border-radius:6px;padding:10px 12px}
table{width:100%;border-collapse:collapse}
th{font-size:8pt;text-transform:uppercase;letter-spacing:.04em;color:#666;text-align:left;padding:6px 8px;border-bottom:1px solid #bbb}
td{padding:5px 8px;border-bottom:1px solid #eee;vertical-align:top}
tr{break-inside:avoid}
td.child{padding-left:22px}
tr.text td{font-style:italic;color:#555}
tr.parent td{font-weight:600}
.desc{color:#666;font-size:8.5pt;margin-top:2px}
.totals{margin:22px 0 0 auto;width:300px}
.totals td{border:0;padding:3px 8px}
.totals tr.grand td{border-top:1.5px solid #111;font-weight:700;font-size:12pt;padding-top:7px}
.note{margin-top:14px;font-size:9pt}
.sign{display:flex;gap:24px;margin-top:34px;break-inside:avoid}
.sign>div{flex:1;border:1px solid #ddd;border-radius:6px;padding:10px 12px;min-height:110px}
ul{margin:4px 0 0;padding-left:18px}
@page{size:A4;margin:14mm}
@media print{body{padding:0}}
@media (max-width:640px){body{padding:16px}.head{flex-direction:column}.head>div{max-width:100%}.sign{flex-direction:column}}
`;

function lineRow(l: SnapshotLine, hasChildren: boolean): string {
  if (l.kind === "text") return `<tr class="text"><td></td><td colspan="5"${l.parent_id ? ' class="child"' : ""}>${esc(l.label)}</td></tr>`;
  const desc = l.description ? `<div class="desc">${lines(l.description)}</div>` : "";
  const ref = l.source_ref && l.source_ref !== l.code ? ` <span class="muted small">(${esc(l.source_ref)})</span>` : "";
  if (hasChildren) return `<tr class="parent"><td class="num small">${esc(l.code)}</td><td colspan="4">${esc(l.label)}${ref}${desc}</td><td class="right num">${esc(fmtEur(l.total))}</td></tr>`;
  return `<tr><td class="num small">${esc(l.code)}</td><td${l.parent_id ? ' class="child"' : ""}>${esc(l.label)}${ref}${desc}</td><td>${esc(l.unit)}</td><td class="right num">${esc(qty(l.quantity))}</td><td class="right num">${esc(fmtEur(l.unit_price))}</td><td class="right num">${esc(fmtEur(l.total))}</td></tr>`;
}

function linesTable(all: SnapshotLine[]): string {
  const parents = new Set(all.filter((l) => l.parent_id).map((l) => l.parent_id));
  return `<table><thead><tr><th style="width:11%">${esc(t("devis.cols.code"))}</th><th>${esc(t("devis.cols.label"))}</th><th style="width:7%">${esc(t("devis.cols.unit"))}</th><th class="right" style="width:10%">${esc(t("devis.cols.quantity"))}</th><th class="right" style="width:14%">${esc(t("devis.cols.unitPrice"))}</th><th class="right" style="width:15%">${esc(t("devis.cols.total"))}</th></tr></thead><tbody>${all.map((l) => lineRow(l, parents.has(l.id))).join("")}</tbody></table>`;
}

/** Page HTML complète du devis. */
export function quoteHtml(q: Quote, ctx: PrintContext): string {
  const s = q.snapshot;
  if (!s) return "";
  const { org } = ctx;
  const ref = `${q.number}-v${q.version}`;
  const orgLines = [org.address, [org.postal_code, org.city].filter(Boolean).join(" "), org.vat && t("devis.print.vat", { vat: org.vat }), formatPhone(org.phone, org.country), org.email].filter(Boolean);
  const c = s.client;
  const clientLines = c ? [c.contact_name !== c.name ? c.contact_name : "", c.address, [c.postal_code, c.city].filter(Boolean).join(" "), c.vat && t("devis.print.vat", { vat: c.vat })].filter(Boolean) : [];
  const site = [s.project.address, [s.project.postal_code, s.project.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  const body =
    q.presentation === "by_lot"
      ? s.lots
          .map(
            (l) =>
              `<h2><span>${esc([l.code, l.name].filter(Boolean).join(" · "))}</span><span class="num">${esc(fmtEur(l.total))}</span></h2><ul class="small muted">${l.lines
                .filter((x) => !x.parent_id && x.kind !== "text")
                .map((x) => `<li>${esc(x.label)}</li>`)
                .join("")}</ul>`,
          )
          .join("")
      : s.lots.map((l) => `<h2><span>${esc([l.code, l.name].filter(Boolean).join(" · "))}</span><span class="num">${esc(fmtEur(l.total))}</span></h2>${linesTable(l.lines)}`).join("");

  const options = s.options.length ? `<h2><span>${esc(t("devis.print.options"))}</span><span class="small muted">${esc(t("devis.print.optionsHint"))}</span></h2>${linesTable(s.options)}` : "";

  const vatRows = s.project.reverse_charge
    ? `<tr><td>${esc(t("devis.vatLabel"))}</td><td class="right small">${esc(t("devis.reverseCharge"))}</td></tr>`
    : s.vat.map((v) => `<tr><td>${esc(t("devis.vatLine", { rate: fmtNum(v.rate), base: fmtEur(v.base) }))}</td><td class="right num">${esc(fmtEur(v.vat))}</td></tr>`).join("");

  const notes: string[] = [];
  if (s.project.reverse_charge && ctx.reverseChargeMention) notes.push(ctx.reverseChargeMention);
  if (!s.project.reverse_charge && s.vat.some((v) => v.rate === 6) && ctx.reducedVatMention) notes.push(ctx.reducedVatMention);

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ref)}</title><style>${CSS}</style></head><body>
<div class="head">
  <div><strong style="font-size:13pt">${esc(org.name)}</strong><div class="small muted">${orgLines.map(esc).join("<br>")}</div></div>
  <div class="box"><div class="small muted">${esc(t("devis.print.to"))}</div>${c ? `<strong>${esc(c.name)}</strong><div class="small">${clientLines.map(esc).join("<br>")}</div>` : `<span class="muted">${esc(t("devis.print.noClient"))}</span>`}</div>
</div>
<h1>${esc(t("devis.print.title", { ref }))}</h1>
<div class="muted">${esc(q.title || s.project.name)}</div>
<div class="small muted" style="margin-top:6px">${esc(t("devis.print.site", { name: s.project.name, address: site || "—" }))}<br>${esc(t("devis.print.date", { date: fmtDate(q.sent_at ?? s.taken_at) }))}${q.valid_until ? ` · ${esc(t("devis.print.validUntil", { date: fmtDate(q.valid_until) }))}` : ""}</div>
${q.intro ? `<p>${lines(q.intro)}</p>` : ""}
${body}
${options}
<table class="totals">
  <tr><td>${esc(t("devis.totalExcl"))}</td><td class="right num">${esc(fmtEur(s.total_excl))}</td></tr>
  ${vatRows}
  <tr class="grand"><td>${esc(t("devis.totalIncl"))}</td><td class="right num">${esc(fmtEur(s.total_incl))}</td></tr>
</table>
${notes.map((n) => `<p class="note muted">${lines(n)}</p>`).join("")}
${q.conditions ? `<p class="note"><strong>${esc(t("devis.quotes.conditions"))}</strong><br>${lines(q.conditions)}</p>` : ""}
<div class="sign">
  <div><div class="small muted">${esc(t("devis.print.signCompany", { name: org.name }))}</div></div>
  <div><div class="small muted">${esc(t("devis.print.signClient"))}</div>${q.status === "accepted" ? `<p>${esc(t("devis.print.acceptedBy", { name: q.accepted_by_name || "—", date: fmtDate(q.accepted_at) }))}</p>` : ""}</div>
</div>
</body></html>`;
}

/** Ouvre la boîte d'impression du navigateur sur le devis (« Enregistrer en PDF » y est proposé). */
export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 120_000);
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}
