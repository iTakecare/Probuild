/**
 * Demandes de modification d'une offre déjà remise (§ 4.9) : avant / après, accepter ou refuser.
 * Les deux versions restent dans l'historique, quelle que soit la décision.
 */
import { t } from "@/i18n";
import type { Partner } from "@/domain/types";
import { Badge, Card, ErrorNote } from "@/components/ui";
import { fmtDateTime, fmtEur } from "@/lib/format";
import { useDecideChange } from "./api";
import { currentOffer, pendingChange } from "./logic";
import { OFFER_TONE } from "./shared";
import type { TenderInvitation, TenderItem, TenderOffer, TenderOfferItem } from "./types";

export function ChangesCard({ tenderItems, invitations, offers, offerItems, partnerById, tenderId, canEdit }: {
  tenderItems: TenderItem[];
  invitations: TenderInvitation[];
  offers: TenderOffer[];
  offerItems: TenderOfferItem[];
  partnerById: Map<string, Partner>;
  tenderId: string;
  canEdit: boolean;
}) {
  const decide = useDecideChange(tenderId);
  const pending = invitations.map((inv) => ({ inv, next: pendingChange(offers, inv.id), before: currentOffer(offers, inv.id) })).filter((x) => x.next);
  const versions = invitations.map((inv) => ({ inv, list: offers.filter((o) => o.invitation_id === inv.id).sort((a, b) => a.version - b.version) })).filter((x) => x.list.length > 1);
  if (pending.length === 0 && versions.length === 0) return null;

  const price = (offerId: string | undefined, itemId: string) => {
    const line = offerItems.find((l) => l.offer_id === offerId && l.tender_item_id === itemId);
    return line && !line.not_quoted && line.unit_price !== null ? Number(line.unit_price) : null;
  };

  return (
    <Card title={t("consultations.change.title")} actions={pending.length > 0 ? <Badge tone="info">{t("consultations.change.pending", { n: pending.length })}</Badge> : undefined}>
      <div className="space-y-5">
        {pending.map(({ inv, next, before }) => {
          const changed = tenderItems.filter((i) => price(before?.id, i.id) !== price(next!.id, i.id));
          return (
            <div key={inv.id} className="rounded-xl border border-info/30 bg-info/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-medium">{partnerById.get(inv.partner_id)?.name ?? "—"}</span>
                  <span className="ml-2 text-xs text-muted">{t("consultations.change.askedOn", { date: fmtDateTime(next!.submitted_at) })}</span>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    <button type="button" className="btn-outline" disabled={decide.isPending} onClick={() => decide.mutate({ offerId: next!.id, accept: false })}>
                      {t("consultations.change.refuse")}
                    </button>
                    <button type="button" className="btn-accent" disabled={decide.isPending} onClick={() => decide.mutate({ offerId: next!.id, accept: true })}>
                      {t("consultations.change.accept")}
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[26rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="py-1 pr-3 font-medium">{t("consultations.compare.item")}</th>
                      <th className="py-1 pr-3 text-right font-medium">{t("consultations.change.before")}</th>
                      <th className="py-1 text-right font-medium">{t("consultations.change.after")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changed.map((i) => (
                      <tr key={i.id} className="border-t border-line/60">
                        <td className="py-1.5 pr-3">
                          {i.code && <span className="num mr-2 text-muted">{i.code}</span>}
                          {i.label}
                        </td>
                        <td className="num py-1.5 pr-3 text-right text-muted">{fmtEur(price(before?.id, i.id))}</td>
                        <td className="num py-1.5 text-right font-medium">{fmtEur(price(next!.id, i.id))}</td>
                      </tr>
                    ))}
                    {changed.length === 0 && (
                      <tr className="border-t border-line/60">
                        <td colSpan={3} className="py-1.5 text-muted">
                          {t("consultations.change.samePrices")}
                        </td>
                      </tr>
                    )}
                    {(Number(before?.global_discount ?? 0) > 0 || Number(next!.global_discount) > 0) && (
                      <tr className="border-t border-line/60">
                        <td className="py-1.5 pr-3">{t("consultations.compare.discount")}</td>
                        <td className="num py-1.5 pr-3 text-right text-muted">{before ? `− ${fmtEur(Number(before.global_discount))}` : "—"}</td>
                        <td className="num py-1.5 text-right font-medium">− {fmtEur(Number(next!.global_discount))}</td>
                      </tr>
                    )}
                    <tr className="border-t border-line font-medium">
                      <td className="py-1.5 pr-3">{t("consultations.compare.total")}</td>
                      <td className="num py-1.5 pr-3 text-right text-muted">{fmtEur(before ? Number(before.total) : null)}</td>
                      <td className="num py-1.5 text-right">{fmtEur(Number(next!.total))}</td>
                    </tr>
                    <tr className="border-t border-line/60">
                      <td className="py-1.5 pr-3">{t("consultations.compare.leadTime")}</td>
                      <td className="num py-1.5 pr-3 text-right text-muted">{before?.lead_time_days != null ? t("consultations.days", { n: before.lead_time_days }) : "—"}</td>
                      <td className="num py-1.5 text-right">{next!.lead_time_days != null ? t("consultations.days", { n: next!.lead_time_days }) : "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {next!.comment && <p className="mt-2 whitespace-pre-line text-xs text-muted">{next!.comment}</p>}
            </div>
          );
        })}
        <ErrorNote error={decide.error} />
        {versions.length > 0 && (
          <div>
            <div className="eyebrow mb-2">{t("consultations.change.history")}</div>
            <ul className="space-y-2 text-sm">
              {versions.map(({ inv, list }) => (
                <li key={inv.id}>
                  <span className="font-medium">{partnerById.get(inv.partner_id)?.name ?? "—"}</span>
                  <ul className="mt-1 space-y-1 text-xs text-muted">
                    {list.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center gap-2">
                        <span className="num">{t("consultations.change.version", { n: o.version })}</span>
                        <span>{fmtDateTime(o.submitted_at)}</span>
                        <span className="num">{fmtEur(Number(o.total))}</span>
                        <Badge tone={OFFER_TONE[o.status]}>{t(`consultations.offerStatuses.${o.status}`)}</Badge>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
