/**
 * Mise en page pour l'impression et l'enregistrement en PDF (boîte d'impression du navigateur) :
 * procès-verbal de réception et état d'avancement. Aucun coût ni marge n'y figure.
 */
import { t } from "@/i18n";
import { fmtDate, fmtEur, fmtPct } from "@/lib/format";
import type { Item, Lot, Organization, Partner, Project } from "@/domain/types";
import { itemTotal, lineAmount, retainedPct, statementTotals } from "./calc";
import type { ProgressLine, ProgressStatement, Reception, Reserve, Signature } from "./types";

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const lines = (s: string) => esc(s).replace(/\n/g, "<br>");

const CSS = `
*{box-sizing:border-box}
body{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;font-size:10.5pt;color:#111;margin:0;padding:28px 32px;line-height:1.45}
h1{font-size:17pt;margin:18px 0 2px}
h2{font-size:10.5pt;margin:20px 0 6px;padding:6px 8px;background:#f1f1ee;break-after:avoid}
table{width:100%;border-collapse:collapse;margin-top:4px}
th{text-align:left;font-size:8.5pt;text-transform:uppercase;letter-spacing:.04em;color:#666;border-bottom:1px solid #999;padding:5px 6px}
td{padding:5px 6px;border-bottom:1px solid #e3e3df;vertical-align:top}
.right{text-align:right}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.muted{color:#666}.small{font-size:9pt}
.head{display:flex;justify-content:space-between;gap:24px}
.box{border:1px solid #ccc;border-radius:6px;padding:10px 12px;min-width:38%}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin-top:10px}
.sign{display:flex;gap:24px;margin-top:36px;break-inside:avoid}
.sign>div{flex:1;border-top:1px solid #999;padding-top:6px;min-height:90px}
.total td{font-weight:600;border-top:1px solid #111;border-bottom:0}
@page{margin:14mm}
`;

const orgBlock = (org: Organization) => {
  const l = [org.address, [org.postal_code, org.city].filter(Boolean).join(" "), org.vat ? t("suivi.print.vat", { vat: org.vat }) : "", org.phone, org.email].filter(Boolean);
  return `<div><strong style="font-size:13pt">${esc(org.name)}</strong><div class="small muted">${l.map(esc).join("<br>")}</div></div>`;
};
const siteLine = (p: Project) => [p.address, [p.postal_code, p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
const page = (title: string, body: string) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;

export interface PvContext {
  org: Organization;
  project: Project;
  reception: Reception;
  reserves: Reserve[];
  lot: Lot | undefined;
  partner: Partner | undefined;
  client: Partner | undefined;
  expected: Signature["role"][];
}

/** Procès-verbal de réception : parties, objet, réserves constatées, signatures. */
export function buildPv({ org, project, reception: r, reserves, lot, partner, client, expected }: PvContext): string {
  const title = t(`suivi.receptions.kind.${r.kind}`);
  const other = r.kind === "subcontract" ? partner : client;
  const scope = r.scope === "lot" && lot ? t("suivi.print.scopeLot", { lot: [lot.code, lot.name].filter(Boolean).join(" · ") }) : t("suivi.print.scopeProject");
  const rows = reserves
    .map(
      (x) => `<tr><td class="num">${x.number}</td><td><strong>${esc(x.title)}</strong>${x.description ? `<div class="small muted">${lines(x.description)}</div>` : ""}</td><td>${esc(x.room)}</td><td>${esc(t(`suivi.reserves.severity.${x.severity}`))}</td><td class="num">${esc(x.due_date ? fmtDate(x.due_date) : "—")}</td><td>${esc(t(`suivi.reserves.status.${x.status}`))}</td></tr>`,
    )
    .join("");
  const sign = expected
    .map((role) => {
      const s = (r.signatures ?? []).find((x) => x.role === role);
      const who = role === "contractor" ? org.name : role === "subcontractor" ? (partner?.name ?? "") : role === "client" ? (client?.name ?? "") : "";
      return `<div><div class="small muted">${esc(t(`suivi.receptions.role.${role}`))}${who ? ` — ${esc(who)}` : ""}</div>${s ? `<p>${esc(t("suivi.print.signedBy", { name: s.name, date: fmtDate(s.signed_at) }))}</p>` : ""}</div>`;
    })
    .join("");
  return page(
    `${title} — ${project.name}`,
    `<div class="head">${orgBlock(org)}<div class="box"><div class="small muted">${esc(t(r.kind === "subcontract" ? "suivi.print.subcontractor" : "suivi.print.client"))}</div><strong>${esc(other?.name ?? "—")}</strong><div class="small">${[other?.address, [other?.postal_code, other?.city].filter(Boolean).join(" ")].filter(Boolean).map(esc).join("<br>")}</div></div></div>
<h1>${esc(t("suivi.print.pvTitle", { kind: title }))}</h1>
<div class="grid small">
  <div><span class="muted">${esc(t("suivi.print.site"))}</span> ${esc(project.name)}${siteLine(project) ? `, ${esc(siteLine(project))}` : ""}</div>
  <div><span class="muted">${esc(t("suivi.print.date"))}</span> ${esc(fmtDate(r.reception_date))}</div>
  <div><span class="muted">${esc(t("suivi.print.scope"))}</span> ${esc(scope)}</div>
  <div>${r.with_architect ? esc(t("suivi.print.withArchitect")) : ""}</div>
</div>
<p>${esc(t(reserves.length ? "suivi.print.declarationWith" : "suivi.print.declarationWithout", { n: reserves.length }))}</p>
${r.remarks ? `<h2>${esc(t("suivi.receptions.remarks"))}</h2><p>${lines(r.remarks)}</p>` : ""}
${reserves.length ? `<h2>${esc(t("suivi.print.reserves", { n: reserves.length }))}</h2><table><thead><tr><th>${esc(t("suivi.print.no"))}</th><th>${esc(t("suivi.reserves.title"))}</th><th>${esc(t("suivi.reserves.room"))}</th><th>${esc(t("suivi.reserves.severityLabel"))}</th><th>${esc(t("suivi.reserves.due"))}</th><th>${esc(t("common.status"))}</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
${r.kind === "client_provisional" && r.final_due_date ? `<p class="small">${esc(t("suivi.print.finalDue", { date: fmtDate(r.final_due_date) }))}</p>` : ""}
<div class="sign">${sign}</div>
<p class="small muted" style="margin-top:18px">${esc(t("suivi.print.pvFooter", { date: fmtDate(new Date()) }))}</p>`,
  );
}

export interface StatementContext {
  org: Organization;
  project: Project;
  statement: ProgressStatement;
  lines: ProgressLine[];
  items: Item[];
  lots: Lot[];
  partner: Partner | undefined;
}

/** État d'avancement : cumul précédent, cumul retenu et montant de la période, poste par poste. */
export function buildStatement({ org, project, statement: s, lines: all, items, lots, partner }: StatementContext): string {
  const byId = new Map(items.map((i) => [i.id, i]));
  const totals = statementTotals(all, byId);
  let body = "";
  for (const lot of lots) {
    const own = all.filter((l) => byId.get(l.item_id)?.lot_id === lot.id);
    if (!own.length) continue;
    body += `<h2>${esc([lot.code, lot.name].filter(Boolean).join(" · "))}</h2><table><thead><tr><th>${esc(t("suivi.progress.item"))}</th><th class="right">${esc(t("suivi.progress.itemTotal"))}</th><th class="right">${esc(t("suivi.progress.previous"))}</th><th class="right">${esc(t("suivi.progress.cumulative"))}</th><th class="right">${esc(t("suivi.progress.periodAmount"))}</th></tr></thead><tbody>${own
      .map((l) => {
        const i = byId.get(l.item_id)!;
        return `<tr><td>${esc([i.code, i.label].filter(Boolean).join(" "))}</td><td class="right num">${esc(fmtEur(itemTotal(i)))}</td><td class="right num">${esc(fmtPct(Number(l.previous_pct), 0))}</td><td class="right num">${esc(fmtPct(retainedPct(l), 0))}</td><td class="right num">${esc(fmtEur(lineAmount(l, i)))}</td></tr>`;
      })
      .join("")}</tbody></table>`;
  }
  return page(
    t("suivi.print.statementTitle", { n: s.number }),
    `<div class="head">${orgBlock(org)}<div class="box"><div class="small muted">${esc(t("suivi.print.site"))}</div><strong>${esc(project.name)}</strong><div class="small">${esc(siteLine(project))}</div></div></div>
<h1>${esc(t("suivi.print.statementTitle", { n: s.number }))}</h1>
<div class="small muted">${esc(t("suivi.print.statementSub", { date: fmtDate(s.period_end), status: t(`suivi.progress.status.${s.status}`) }))}${partner ? ` · ${esc(partner.name)}` : ""}</div>
${body}
<table style="margin-top:16px"><tbody><tr class="total"><td>${esc(t("suivi.progress.periodTotal"))}</td><td class="right num">${esc(fmtEur(totals.period))}</td></tr><tr><td class="muted">${esc(t("suivi.progress.cumulativeTotal"))}</td><td class="right num">${esc(fmtEur(totals.cumulative))}</td></tr></tbody></table>
${s.note ? `<p class="small">${lines(s.note)}</p>` : ""}
<div class="sign"><div><div class="small muted">${esc(t("suivi.print.validatedBy"))}</div>${s.validated_at ? `<p>${esc(fmtDate(s.validated_at))}</p>` : ""}</div><div><div class="small muted">${esc(t("suivi.print.controlledBy"))}</div>${s.controlled_at ? `<p>${esc(fmtDate(s.controlled_at))}</p>` : ""}</div></div>`,
  );
}

/** Ouvre la boîte d'impression du navigateur (« Enregistrer en PDF » y est proposé). */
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
