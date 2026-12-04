/** Onglet « Équipe » : intervenants extérieurs du chantier, leur rôle, leur niveau de visibilité et leurs lots (§ 2). */
import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useLots, usePartners, useProjectMemberLots, useProjectMembers, useRemoveProjectMember, useSaveProjectMember, useTrades } from "@/app/api";
import { PROJECT_ROLES, type Project, type ProjectMember, type ProjectRole } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { PhoneInput } from "@/components/PhoneInput";
// Accès d'un intervenant à son espace, par lien personnel (module portail).
import { MemberAccess } from "@/modules/portail/invitations";

interface Draft {
  id?: string;
  role: ProjectRole;
  partner_id: string | null;
  display_name: string;
  email: string;
  phone: string;
  trade_id: string | null;
  visibility_level: 1 | 2 | 3;
  lotIds: string[];
}
const blank: Draft = { role: "subcontractor", partner_id: null, display_name: "", email: "", phone: "", trade_id: null, visibility_level: 1, lotIds: [] };

export function ProjectTeam({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const members = useProjectMembers(project.id);
  const memberLots = useProjectMemberLots(project.id);
  const lots = useLots(project.id);
  const partners = usePartners(project.org_id);
  const trades = useTrades(project.org_id);
  const save = useSaveProjectMember(project.id);
  const remove = useRemoveProjectMember(project.id);
  const [draft, setDraft] = useState<Draft | null>(null);

  const partnerOf = useMemo(() => new Map((partners.data ?? []).map((p) => [p.id, p])), [partners.data]);
  const tradeLabel = useMemo(() => new Map((trades.data ?? []).map((x) => [x.id, x.label])), [trades.data]);
  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const lotsOf = (memberId: string) => (memberLots.data ?? []).filter((x) => x.member_id === memberId).map((x) => x.lot_id);
  const nameOf = (m: ProjectMember) => m.display_name || (m.partner_id ? partnerOf.get(m.partner_id)?.name : "") || "—";

  const edit = (m: ProjectMember) =>
    setDraft({ id: m.id, role: m.role, partner_id: m.partner_id, display_name: m.display_name, email: m.email, phone: m.phone, trade_id: m.trade_id, visibility_level: m.visibility_level, lotIds: lotsOf(m.id) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const partner = draft.partner_id ? partnerOf.get(draft.partner_id) : undefined;
    const { lotIds, ...values } = draft;
    save.mutate(
      {
        member: {
          ...values,
          display_name: values.display_name.trim() || partner?.name || "",
          // Le partenaire relié à une entreprise présente sur BuildFlow ouvre le chantier à cette entreprise.
          member_org_id: partner?.linked_org_id ?? null,
          project_id: project.id,
          org_id: project.org_id,
          status: "active",
        },
        lotIds: values.role === "subcontractor" ? lotIds : [],
      },
      { onSuccess: () => setDraft(null) },
    );
  };

  const isSub = draft?.role === "subcontractor";

  return (
    <div className="space-y-6">
      <Card
        title={t("team.title")}
        padded={false}
        actions={
          canEdit && (
            <button type="button" className="btn-accent h-8 px-3 text-xs" onClick={() => setDraft({ ...blank })}>
              <Plus className="h-3.5 w-3.5" />
              {t("team.add")}
            </button>
          )
        }
      >
        <p className="px-5 pt-3 text-xs text-muted">{t("team.subtitle")}</p>
        <ErrorNote error={members.error ?? remove.error} />
        {members.isLoading ? (
          <Spinner />
        ) : (members.data ?? []).length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<Users className="h-8 w-8" />} title={t("team.empty")} />
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-line/70">
            {(members.data ?? []).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{nameOf(m)}</span>
                    <Badge tone="accent">{t(`roles.project.${m.role}`)}</Badge>
                    {m.trade_id && <Badge>{tradeLabel.get(m.trade_id)}</Badge>}
                    {m.role === "subcontractor" && <Badge tone="info">{t(`team.visibilityLevels.${m.visibility_level}`)}</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {[m.user_id ? t("team.hasAccount") : m.member_org_id ? t("team.orgAccess") : t("team.noAccount"), m.email || (m.partner_id ? partnerOf.get(m.partner_id)?.email : ""), lotsOf(m.id).map((id) => lotName.get(id)).filter(Boolean).join(", ")]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <MemberAccess member={m} projectId={project.id} projectName={project.name} />
                    <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => edit(m)} aria-label={t("common.edit")} title={t("common.edit")}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost h-8 w-8 px-0 text-bad"
                      onClick={() => window.confirm(t("team.removeConfirm")) && remove.mutate(m.id)}
                      aria-label={t("common.remove")}
                      title={t("common.remove")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("team.internal")}>
        <p className="text-sm text-muted">{t("team.internalHelp")}</p>
      </Card>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t("team.edit") : t("team.add")}>
        {draft && (
          <form onSubmit={submit} className="space-y-4">
            <Field label={t("team.role")} hint={t(`roles.projectHelp.${draft.role}`)}>
              <select className="input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as ProjectRole })}>
                {PROJECT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`roles.project.${r}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("team.partner")} hint={t("team.partnerHelp")}>
              <select
                className="input"
                value={draft.partner_id ?? ""}
                onChange={(e) => {
                  const p = partnerOf.get(e.target.value);
                  setDraft({ ...draft, partner_id: e.target.value || null, display_name: p?.name ?? draft.display_name, email: p?.email ?? draft.email, phone: p?.phone ?? draft.phone });
                }}
              >
                <option value="">{t("team.noPartner")}</option>
                {(partners.data ?? []).filter((p) => p.status !== "archived").map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {t(`partners.kinds.${p.kind}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("team.displayName")}>
              <input className="input" value={draft.display_name} onChange={(e) => setDraft({ ...draft, display_name: e.target.value })} required={!draft.partner_id} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("common.email")}>
                <input className="input" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
              </Field>
              <Field label={t("common.phone")}>
                <PhoneInput value={draft.phone} onChange={(phone) => setDraft({ ...draft, phone })} />
              </Field>
            </div>
            {isSub && (
              <>
                <Field label={t("team.trade")}>
                  <select className="input" value={draft.trade_id ?? ""} onChange={(e) => setDraft({ ...draft, trade_id: e.target.value || null })}>
                    <option value="">—</option>
                    {(trades.data ?? []).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("team.visibility")} hint={t(`team.visibilityHelp.${draft.visibility_level}`)}>
                  <select className="input" value={draft.visibility_level} onChange={(e) => setDraft({ ...draft, visibility_level: Number(e.target.value) as 1 | 2 | 3 })}>
                    {[1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        {t(`team.visibilityLevels.${n}`)}
                      </option>
                    ))}
                  </select>
                </Field>
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">{t("team.lots")}</div>
                  {(lots.data ?? []).length === 0 ? (
                    <p className="text-sm text-muted">{t("team.noLots")}</p>
                  ) : (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {(lots.data ?? []).map((l) => (
                        <label key={l.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={draft.lotIds.includes(l.id)}
                            onChange={(e) => setDraft({ ...draft, lotIds: e.target.checked ? [...draft.lotIds, l.id] : draft.lotIds.filter((id) => id !== l.id) })}
                          />
                          {lotName.get(l.id)}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            <ErrorNote error={save.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={save.isPending}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
