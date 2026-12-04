/**
 * Remise de prix par lien personnel, sans compte (§ 4.4, 4.5, 4.9) : la description, identique pour tous, un prix unitaire
 * par poste, remarques, quantité à revoir, variante chiffrée à part, délai d'intervention, questions.
 * Tout passe par les fonctions token_consultations_* : cette page ne lit aucune table, et ne reçoit jamais le prix d'un autre.
 */
import { useState, type FormEvent, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock, Info } from "lucide-react";
import { t } from "@/i18n";
import type { TokenActionProps } from "@/modules/portail/TokenPage";
import { Badge, ErrorNote, Field, Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";
import { fmtDate, fmtDateTime, fmtEur, fmtNum } from "@/lib/format";
import { useTokenAction, useTokenTender } from "./api";
import { Check2, parseNum } from "./shared";
import type { TokenTender } from "./types";
import { DraftForm } from "@/components/FormDraft";

interface Line {
  unit: string;
  notQuoted: boolean;
  remark: string;
  quantityIssue: string;
  variantOn: boolean;
  variantLabel: string;
  variantPrice: string;
  more: boolean;
}
const blankLine: Line = { unit: "", notQuoted: false, remark: "", quantityIssue: "", variantOn: false, variantLabel: "", variantPrice: "", more: false };
const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

function Notice({ tone, children }: { tone: "ok" | "warn" | "bad" | "info"; children: ReactNode }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : tone === "warn" ? Clock : AlertTriangle;
  const tones = { ok: "border-ok/30 bg-ok/10", warn: "border-warn/40 bg-warn/10", bad: "border-bad/30 bg-bad/5", info: "border-info/30 bg-info/5" };
  return (
    <div className={cn("flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm", tones[tone])}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function OfferPage({ token, info }: TokenActionProps) {
  const query = useTokenTender(token);
  if (query.isLoading) return <Spinner />;
  if (query.error || !query.data)
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold">{t("consultations.offer.unavailableTitle")}</h1>
        <p className="mt-2 text-sm text-muted">{t("consultations.offer.unavailable")}</p>
      </div>
    );
  return <Offer token={token} info={info} data={query.data} />;
}

function Offer({ token, info, data }: TokenActionProps & { data: TokenTender }) {
  const { tender, lot, items, clauses, interfaces, invitation, offer, change_request: change } = data;
  const actions = useTokenAction(token);
  const [editing, setEditing] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [signer, setSigner] = useState("");

  const closed = tender.cancelled || !tender.open;
  const decided = invitation.status === "awarded" || invitation.status === "not_retained";
  const mustAccept = tender.clauses_acceptance_required && clauses.length > 0 && !invitation.clauses_accepted_at;
  const canPrice = !closed && !decided && !change && (!offer || editing);

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <div className="eyebrow">{t("consultations.offer.eyebrow")}</div>
        <h1 className="mt-1 text-xl font-semibold">{tender.title}</h1>
        <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
          {info.project && <span>{[info.project.name, info.project.city].filter(Boolean).join(", ")}</span>}
          {lot && <span>{[lot.code, lot.name].filter(Boolean).join(" · ")}</span>}
          {tender.number && <span className="num">{tender.number}</span>}
        </div>
        {info.partner && <p className="mt-3 text-sm">{t("consultations.offer.personal", { name: info.partner.name })}</p>}
        <p className="mt-1 text-sm">
          {tender.deadline ? t("consultations.offer.deadline", { date: fmtDateTime(tender.deadline) }) : t("consultations.offer.noDeadline")}
        </p>
        {tender.description && <p className="mt-3 whitespace-pre-line text-sm">{tender.description}</p>}

        <div className="mt-4 space-y-2">
          {tender.cancelled && <Notice tone="bad">{t("consultations.offer.cancelled")}</Notice>}
          {invitation.status === "awarded" && <Notice tone="ok">{t("consultations.offer.awarded", { org: info.organization?.name ?? "" })}</Notice>}
          {invitation.status === "not_retained" && <Notice tone="info">{t("consultations.offer.notRetained")}</Notice>}
          {invitation.status === "declined" && !offer && <Notice tone="info">{closed ? t("consultations.offer.declined") : t("consultations.offer.declinedOpen")}</Notice>}
          {offer && !decided && (
            <Notice tone="ok">
              {t("consultations.offer.submitted", { date: fmtDateTime(offer.submitted_at), total: fmtEur(Number(offer.total)), name: offer.submitted_by_name })}
              {offer.is_late && <Badge tone="warn" className="ml-2">{t("consultations.late")}</Badge>}
            </Notice>
          )}
          {change && <Notice tone="info">{t("consultations.offer.changePending", { date: fmtDateTime(change.submitted_at), total: fmtEur(Number(change.total)) })}</Notice>}
          {!tender.cancelled && !tender.open && !decided && <Notice tone="warn">{t("consultations.offer.closed")}</Notice>}
          {!closed && !decided && tender.late_now && !offer && <Notice tone="warn">{t("consultations.offer.lateNow")}</Notice>}
        </div>
      </section>

      {clauses.length > 0 && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t("consultations.offer.clauses")}</h2>
          <div className="mt-3 space-y-3">
            {clauses.map((c, i) => (
              <details key={i} className="rounded-xl border border-line px-3 py-2" open={mustAccept}>
                <summary className="cursor-pointer text-sm font-medium">
                  {c.title}
                  {c.category && <span className="ml-2 text-xs font-normal text-muted">{c.category}</span>}
                </summary>
                <p className="mt-2 whitespace-pre-line text-sm text-muted">{c.body}</p>
              </details>
            ))}
          </div>
          {invitation.clauses_accepted_at ? (
            <p className="mt-3 text-sm text-ok">{t("consultations.offer.clausesAccepted", { name: invitation.clauses_accepted_by, date: fmtDateTime(invitation.clauses_accepted_at) })}</p>
          ) : tender.clauses_acceptance_required && !closed && !decided ? (
            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (signer.trim().length >= 2) actions.acceptClauses.mutate(signer.trim());
              }}
            >
              <p className="text-sm">{t("consultations.offer.clausesRequired")}</p>
              <Field label={t("consultations.offer.yourName")}>
                <input className="input" value={signer} onChange={(e) => setSigner(e.target.value)} autoComplete="name" required />
              </Field>
              <button type="submit" className="btn-accent" disabled={signer.trim().length < 2 || actions.acceptClauses.isPending}>
                {t("consultations.offer.acceptClauses")}
              </button>
              <ErrorNote error={actions.acceptClauses.error} />
            </form>
          ) : null}
        </section>
      )}

      {interfaces.length > 0 && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t("consultations.offer.interfaces")}</h2>
          <p className="mt-1 text-sm text-muted">{t("consultations.offer.interfacesHint")}</p>
          <ul className="mt-3 divide-y divide-line/70">
            {interfaces.map((x, i) => (
              <li key={i} className={cn("py-2 text-sm", x.mine && "font-medium")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{x.label}</span>
                  <Badge tone={x.mine ? "accent" : "neutral"}>{x.responsible === "trades" ? x.trades.join(", ") || t("consultations.responsibles.trades") : t(`consultations.responsibles.${x.responsible}`)}</Badge>
                </div>
                {x.note && <p className="mt-0.5 text-xs font-normal text-muted">{x.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canPrice && mustAccept && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold">{t("consultations.offer.items", { n: items.length })}</h2>
          <ItemsReadOnly items={items} />
          <p className="mt-3 text-sm text-muted">{t("consultations.offer.acceptFirst")}</p>
        </section>
      )}
      {canPrice && !mustAccept && <PriceForm data={data} submit={actions.submit} isChange={!!offer} onCancel={offer ? () => setEditing(false) : undefined} onDone={() => setEditing(false)} />}

      {!canPrice && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-semibold">{offer ? t("consultations.offer.yourOffer") : t("consultations.offer.items", { n: items.length })}</h2>
          <ItemsReadOnly items={items} offer={offer} />
          {offer && (
            <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {Number(offer.global_discount) > 0 && <Row label={t("consultations.offer.discount")} value={`− ${fmtEur(Number(offer.global_discount))}`} />}
              <Row label={t("consultations.offer.total")} value={fmtEur(Number(offer.total))} strong />
              <Row label={t("consultations.offer.leadTime")} value={offer.lead_time_days != null ? t("consultations.days", { n: offer.lead_time_days }) : "—"} />
              <Row label={t("consultations.offer.availableFrom")} value={[fmtDate(offer.available_from), offer.availability_note].filter((x) => x && x !== "—").join(" · ") || "—"} />
            </dl>
          )}
          {offer && offer.comment && <p className="mt-3 whitespace-pre-line text-sm text-muted">{offer.comment}</p>}
          {offer && !closed && !decided && !change && (
            <div className="mt-4">
              <button type="button" className="btn-outline" onClick={() => setEditing(true)}>
                {t("consultations.offer.modify")}
              </button>
              <p className="mt-2 text-xs text-muted">{t("consultations.offer.modifyHint")}</p>
            </div>
          )}
        </section>
      )}

      <QuestionsSection data={data} ask={actions.ask} canAsk={!closed && !decided} />

      {!closed && !decided && !offer && invitation.status !== "declined" && (
        <section className="card p-5 sm:p-6">
          {!declining ? (
            <button type="button" className="btn-ghost" onClick={() => setDeclining(true)}>
              {t("consultations.offer.decline")}
            </button>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                actions.decline.mutate(reason.trim(), { onSuccess: () => setDeclining(false) });
              }}
            >
              <Field label={t("consultations.offer.declineReason")} hint={t("common.optional")}>
                <textarea className="input h-auto py-2" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost" onClick={() => setDeclining(false)}>
                  {t("common.cancel")}
                </button>
                <button type="submit" className="btn-outline" disabled={actions.decline.isPending}>
                  {t("consultations.offer.declineConfirm")}
                </button>
              </div>
              <ErrorNote error={actions.decline.error} />
            </form>
          )}
        </section>
      )}
      <p className="px-1 text-xs text-faint">{t("consultations.offer.privacy")}</p>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1">
      <dt className="text-muted">{label}</dt>
      <dd className={cn("num text-right", strong && "text-base font-semibold")}>{value}</dd>
    </div>
  );
}

const qty = (q: number) => fmtNum(Number(q), Number.isInteger(Number(q)) ? 0 : 2);

function ItemsReadOnly({ items, offer }: { items: TokenTender["items"]; offer?: TokenTender["offer"] }) {
  return (
    <ul className="mt-3 divide-y divide-line/70">
      {items.map((i) => {
        const line = offer?.items.find((l) => l.tender_item_id === i.id);
        return (
          <li key={i.id} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>
                {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                <span className="font-medium">{i.label}</span>
              </span>
              <span className="num text-xs text-muted">
                {qty(i.quantity)} {i.unit}
              </span>
            </div>
            {i.description && <p className="mt-1 whitespace-pre-line text-xs text-muted">{i.description}</p>}
            {line && (
              <div className="mt-1 text-xs">
                {line.not_quoted || line.unit_price === null ? (
                  <span className="text-warn">{t("consultations.compare.notQuoted")}</span>
                ) : (
                  <span className="num">
                    {fmtEur(Number(line.unit_price))} / {i.unit} · {fmtEur(Number(line.unit_price) * Number(i.quantity))}
                  </span>
                )}
                {line.remark && <span className="ml-2 text-muted">{line.remark}</span>}
                {line.quantity_issue && <div className="text-warn">{t("consultations.compare.quantityIssue", { text: line.quantity_issue })}</div>}
                {(line.variant_label || line.variant_unit_price !== null) && <div className="text-info">{t("consultations.compare.variant", { label: line.variant_label || "—", price: fmtEur(line.variant_unit_price === null ? null : Number(line.variant_unit_price)) })}</div>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PriceForm({ data, submit, isChange, onCancel, onDone }: { data: TokenTender; submit: ReturnType<typeof useTokenAction>["submit"]; isChange: boolean; onCancel?: () => void; onDone: () => void }) {
  const { tender, items, offer } = data;
  const [lines, setLines] = useState<Record<string, Line>>(() =>
    Object.fromEntries(
      items.map((i) => {
        const l = offer?.items.find((x) => x.tender_item_id === i.id);
        return [i.id, l ? { unit: str(l.unit_price), notQuoted: l.not_quoted, remark: l.remark, quantityIssue: l.quantity_issue, variantOn: !!l.variant_label || l.variant_unit_price !== null, variantLabel: l.variant_label, variantPrice: str(l.variant_unit_price), more: !!(l.remark || l.quantity_issue || l.variant_label) } : { ...blankLine }];
      }),
    ),
  );
  const [name, setName] = useState(offer?.submitted_by_name ?? "");
  const [lead, setLead] = useState(offer?.lead_time_days != null ? String(offer.lead_time_days) : "");
  const [from, setFrom] = useState(offer?.available_from ?? "");
  const [availability, setAvailability] = useState(offer?.availability_note ?? "");
  const [discount, setDiscount] = useState(offer && Number(offer.global_discount) > 0 ? str(Number(offer.global_discount)) : "");
  const [comment, setComment] = useState(isChange ? "" : (offer?.comment ?? ""));
  const [tried, setTried] = useState(false);

  const set = (id: string, patch: Partial<Line>) => setLines((all) => ({ ...all, [id]: { ...all[id], ...patch } }));
  const priceOf = (id: string) => (lines[id].notQuoted ? null : parseNum(lines[id].unit));
  const subtotal = items.reduce((s, i) => s + (priceOf(i.id) ?? 0) * Number(i.quantity), 0);
  const discountValue = parseNum(discount) ?? 0;
  const missing = items.filter((i) => priceOf(i.id) === null);
  const invalid = items.some((i) => !lines[i.id].notQuoted && lines[i.id].unit.trim() !== "" && (parseNum(lines[i.id].unit) === null || (parseNum(lines[i.id].unit) ?? 0) < 0));
  const leadOk = /^\d{1,4}$/.test(lead.trim());
  const problems: string[] = [];
  if (invalid) problems.push(t("consultations.offer.errInvalid"));
  if (missing.length === items.length) problems.push(t("consultations.offer.errNoPrice"));
  else if (missing.length > 0 && !tender.partial_allowed) problems.push(t("consultations.offer.errMissing", { n: missing.length }));
  if (!leadOk) problems.push(t("consultations.offer.errLead"));
  if (name.trim().length < 2) problems.push(t("consultations.offer.errName"));
  if (discountValue < 0) problems.push(t("consultations.offer.errInvalid"));

  const send = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.length > 0) return;
    submit.mutate(
      {
        submitted_by_name: name.trim(),
        lead_time_days: lead.trim(),
        available_from: from || null,
        availability_note: availability.trim(),
        comment: comment.trim(),
        global_discount: discountValue,
        items: items.map((i) => {
          const l = lines[i.id];
          const price = priceOf(i.id);
          return {
            tender_item_id: i.id,
            unit_price: price,
            not_quoted: price === null,
            remark: l.remark.trim(),
            quantity_issue: l.quantityIssue.trim(),
            variant_label: l.variantOn ? l.variantLabel.trim() : "",
            variant_unit_price: l.variantOn ? parseNum(l.variantPrice) : null,
          };
        }),
      },
      { onSuccess: onDone },
    );
  };

  return (
    <DraftForm draftLabel="offer" onSubmit={send} className="card p-5 sm:p-6" noValidate>
      <h2 className="text-base font-semibold">{isChange ? t("consultations.offer.changeTitle") : t("consultations.offer.priceTitle")}</h2>
      <p className="mt-1 text-sm text-muted">{isChange ? t("consultations.offer.changeHint") : t("consultations.offer.priceHint")}</p>

      <ul className="mt-4 space-y-3">
        {items.map((i) => {
          const l = lines[i.id];
          const price = priceOf(i.id);
          return (
            <li key={i.id} className={cn("rounded-xl border border-line p-3", tried && price === null && !tender.partial_allowed && "border-bad/50")}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm">
                  {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                  <span className="font-medium">{i.label}</span>
                </span>
                <span className="num text-sm text-muted">
                  {qty(i.quantity)} {i.unit}
                </span>
              </div>
              {i.description && <p className="mt-1 whitespace-pre-line text-xs text-muted">{i.description}</p>}
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="block w-40">
                  <span className="mb-1 block text-xs font-medium text-muted">{t("consultations.offer.unitPrice", { unit: i.unit })}</span>
                  <input className="input num text-right" inputMode="decimal" value={l.unit} disabled={l.notQuoted} onChange={(e) => set(i.id, { unit: e.target.value })} placeholder="0,00" aria-label={t("consultations.offer.unitPrice", { unit: i.unit })} />
                </label>
                <div className="pb-2 text-sm">
                  <span className="text-muted">{t("consultations.offer.amount")} </span>
                  <span className="num font-medium">{price === null ? "—" : fmtEur(price * Number(i.quantity))}</span>
                </div>
                <button type="button" className="btn-ghost ml-auto text-xs" onClick={() => set(i.id, { more: !l.more })}>
                  {l.more ? t("consultations.offer.less") : t("consultations.offer.more")}
                </button>
              </div>
              {l.more && (
                <div className="mt-3 space-y-3">
                  {tender.partial_allowed && (
                    <Check2 checked={l.notQuoted} onChange={(notQuoted) => set(i.id, { notQuoted })}>
                      {t("consultations.offer.notQuoted")}
                    </Check2>
                  )}
                  <Field label={t("consultations.offer.remark")}>
                    <input className="input" value={l.remark} onChange={(e) => set(i.id, { remark: e.target.value })} />
                  </Field>
                  <Field label={t("consultations.offer.quantityIssue")} hint={t("consultations.offer.quantityIssueHint")}>
                    <input className="input" value={l.quantityIssue} onChange={(e) => set(i.id, { quantityIssue: e.target.value })} />
                  </Field>
                  <Check2 checked={l.variantOn} onChange={(variantOn) => set(i.id, { variantOn })}>
                    {t("consultations.offer.variant")}
                  </Check2>
                  {l.variantOn && (
                    <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                      <Field label={t("consultations.offer.variantLabel")}>
                        <input className="input" value={l.variantLabel} onChange={(e) => set(i.id, { variantLabel: e.target.value })} />
                      </Field>
                      <Field label={t("consultations.offer.variantPrice", { unit: i.unit })}>
                        <input className="input num text-right" inputMode="decimal" value={l.variantPrice} onChange={(e) => set(i.id, { variantPrice: e.target.value })} placeholder="0,00" />
                      </Field>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label={t("consultations.offer.leadTimeField")} hint={t("consultations.offer.leadTimeHint")}>
          <input className={cn("input num", tried && !leadOk && "border-bad/60")} inputMode="numeric" value={lead} onChange={(e) => setLead(e.target.value)} required />
        </Field>
        <Field label={t("consultations.offer.availableFromField")}>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label={t("consultations.offer.availabilityNote")} className="sm:col-span-2">
          <input className="input" value={availability} onChange={(e) => setAvailability(e.target.value)} />
        </Field>
        <Field label={t("consultations.offer.discountField")} hint={t("consultations.offer.discountHint")}>
          <input className="input num text-right" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0,00" />
        </Field>
        <Field label={t("consultations.offer.yourName")}>
          <input className={cn("input", tried && name.trim().length < 2 && "border-bad/60")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </Field>
        <Field label={isChange ? t("consultations.offer.changeComment") : t("consultations.offer.comment")} className="sm:col-span-2">
          <textarea className="input h-auto py-2" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3">
        <div className="text-sm text-muted">
          {t("consultations.offer.totalExclVat")}
          {discountValue > 0 && <span className="ml-2 text-xs">{t("consultations.offer.afterDiscount", { amount: fmtEur(discountValue) })}</span>}
        </div>
        <div className="num text-xl font-semibold">{fmtEur(subtotal - discountValue)}</div>
      </div>

      {tried && problems.length > 0 && (
        <div className="mt-3">
          <Notice tone="bad">
            <ul className="list-inside list-disc">
              {[...new Set(problems)].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}
      {tender.late_now && (
        <div className="mt-3">
          <Notice tone="warn">{t("consultations.offer.lateNow")}</Notice>
        </div>
      )}
      <div className="mt-3">
        <ErrorNote error={submit.error} />
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        )}
        <button type="submit" className="btn-accent" disabled={submit.isPending}>
          {submit.isPending ? t("common.saving") : isChange ? t("consultations.offer.sendChange") : t("consultations.offer.send")}
        </button>
      </div>
    </DraftForm>
  );
}

function QuestionsSection({ data, ask, canAsk }: { data: TokenTender; ask: ReturnType<typeof useTokenAction>["ask"]; canAsk: boolean }) {
  const [question, setQuestion] = useState("");
  const [itemId, setItemId] = useState("");
  const { questions, items, tender } = data;
  if (!canAsk && questions.length === 0) return null;
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-base font-semibold">{t("consultations.offer.questions")}</h2>
      <p className="mt-1 text-sm text-muted">{tender.public_qa ? t("consultations.offer.questionsPublic") : t("consultations.offer.questionsPrivate")}</p>
      {questions.length > 0 && (
        <ul className="mt-3 divide-y divide-line/70">
          {questions.map((q) => {
            const item = items.find((i) => i.id === q.tender_item_id);
            return (
              <li key={q.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={q.mine ? "accent" : "neutral"}>{q.mine ? t("consultations.offer.questionMine") : t("consultations.offer.questionOther")}</Badge>
                  <span>{fmtDateTime(q.asked_at)}</span>
                  {item && <span>{[item.code, item.label].filter(Boolean).join(" ")}</span>}
                </div>
                <p className="mt-1 whitespace-pre-line">{q.question}</p>
                {q.answered_at ? <p className="mt-2 whitespace-pre-line rounded-xl bg-surface-2 px-3 py-2">{q.answer}</p> : <p className="mt-1 text-xs text-muted">{t("consultations.offer.questionWaiting")}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {canAsk && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim().length < 3) return;
            ask.mutate({ question: question.trim(), itemId: itemId || null }, { onSuccess: () => { setQuestion(""); setItemId(""); } });
          }}
        >
          <Field label={t("consultations.offer.ask")}>
            <textarea className="input h-auto py-2" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </Field>
          <Field label={t("consultations.offer.askItem")}>
            <select className="input" value={itemId} onChange={(e) => setItemId(e.target.value)}>
              <option value="">{t("consultations.offer.askGeneral")}</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {[i.code, i.label].filter(Boolean).join(" ")}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" className="btn-outline" disabled={question.trim().length < 3 || ask.isPending}>
            {t("consultations.offer.askSend")}
          </button>
          <ErrorNote error={ask.error} />
        </form>
      )}
    </section>
  );
}
