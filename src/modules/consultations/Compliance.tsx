/**
 * Documents obligatoires des sous-traitants (§ 5.4 à 5.6) : attestations ONSS et fiscale (art. 30bis), RC professionnelle,
 * décennale, accès à la profession… Un document validé reste attaché au sous-traitant et sert à tous ses chantiers
 * jusqu'à son échéance. Document manquant ou expiré : démarrage bloqué, sauf dérogation motivée et horodatée.
 */
import { useState, type FormEvent } from "react";
import { AlertTriangle, FileCheck2, FileUp, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { useCurrentOrg, useOrg } from "@/app/org";
import { usePartners } from "@/app/api";
import type { Partner, Project } from "@/domain/types";
import { Badge, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { errorMessage, fileUrl, uploadFile } from "@/lib/db";
import { fmtDate, fmtDateTime, todayIso } from "@/lib/format";
import { useDeleteRequirement, useOrgRequirements, usePartnerDocuments, useProjectRequirements, useSavePartnerDocument, useSaveRequirement } from "./api";
import { requirementState, type ComplianceState } from "./logic";
import { COMPLIANCE_TONE } from "./shared";
import { DOCUMENT_KINDS, type DocumentRequirement, type PartnerDocument } from "./types";

const kindLabel = (kind: string, label?: string) => (kind === "other" && label ? label : (DOCUMENT_KINDS as readonly string[]).includes(kind) ? t(`consultations.docKinds.${kind}`) : label || kind);
const BLOCKING: ComplianceState[] = ["missing", "expired", "to_validate"];

/** La fenêtre s'ouvre dans le geste de l'utilisateur (sinon le navigateur la bloque) ; l'adresse signée arrive ensuite. */
async function openFile(path: string) {
  const w = window.open("", "_blank");
  if (w) w.opener = null;
  try {
    const url = await fileUrl(path);
    if (w) w.location.href = url;
    else window.location.href = url;
  } catch (e) {
    w?.close();
    window.alert(errorMessage(e));
  }
}

/** Documents exigés sur un chantier, sous-traitant par sous-traitant. */
export function ProjectCompliance({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const { userId } = useAuth();
  const requirements = useProjectRequirements(project.id);
  const docs = usePartnerDocuments(org.id);
  const partners = usePartners(org.id);
  const saveReq = useSaveRequirement();
  const saveDoc = useSavePartnerDocument(org.id);
  const removeReq = useDeleteRequirement();
  const [adding, setAdding] = useState(false);
  const [attach, setAttach] = useState<DocumentRequirement | null>(null);
  const [waive, setWaive] = useState<DocumentRequirement | null>(null);

  const today = todayIso();
  const partnerById = new Map((partners.data ?? []).map((p) => [p.id, p]));
  const rows = (requirements.data ?? []).map((r) => ({ r, ...requirementState(r, docs.data ?? [], today) }));
  const byPartner = new Map<string, typeof rows>();
  for (const row of rows) byPartner.set(row.r.partner_id, [...(byPartner.get(row.r.partner_id) ?? []), row]);
  const blocking = rows.filter((x) => BLOCKING.includes(x.state)).length;
  const expiring = rows.filter((x) => x.state === "expiring").length;

  const validate = (r: DocumentRequirement, doc: PartnerDocument) =>
    saveDoc.mutate({ id: doc.id, status: "validated", validated_at: new Date().toISOString(), validated_by: userId } as Partial<PartnerDocument> & { id: string }, { onSuccess: () => saveReq.mutate({ id: r.id, status: "validated", partner_document_id: doc.id }) });
  const refuse = (r: DocumentRequirement, doc: PartnerDocument) => saveDoc.mutate({ id: doc.id, status: "refused" }, { onSuccess: () => saveReq.mutate({ id: r.id, status: "requested", partner_document_id: null }) });

  const newButton = canEdit && (
    <button type="button" className="btn-accent" onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" />
      {t("consultations.docs.request")}
    </button>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("consultations.docs.introProject")}</p>
        {newButton}
      </div>
      {(blocking > 0 || expiring > 0) && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <span>
            {blocking > 0 && t("consultations.docs.alertBlocking", { n: blocking })} {expiring > 0 && t("consultations.docs.alertExpiring", { n: expiring })}
          </span>
        </div>
      )}
      <ErrorNote error={requirements.error ?? docs.error ?? saveReq.error ?? saveDoc.error ?? removeReq.error} />
      {requirements.isLoading || docs.isLoading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="h-8 w-8" />} title={t("consultations.docs.emptyProject")} body={t("consultations.docs.emptyProjectBody")} action={newButton || undefined} />
      ) : (
        <div className="space-y-4">
          {[...byPartner.entries()].map(([partnerId, list]) => (
            <section key={partnerId} className="card overflow-hidden">
              <header className="border-b border-line/70 px-5 py-3 text-sm font-semibold">{partnerById.get(partnerId)?.name ?? "—"}</header>
              <ul className="divide-y divide-line/70">
                {list.map(({ r, state, doc }) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">{kindLabel(r.kind, r.label)}</span>
                        <Badge tone={COMPLIANCE_TONE[state]}>{t(`consultations.docStates.${state}`)}</Badge>
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                        {doc?.expires_at && <span>{t("consultations.docs.expiresOn", { date: fmtDate(doc.expires_at) })}</span>}
                        {doc?.file_path && (
                          <button type="button" className="underline" onClick={() => openFile(doc.file_path!)}>
                            {t("consultations.docs.view")}
                          </button>
                        )}
                        {state === "waived" && <span>{t("consultations.docs.waivedOn", { date: fmtDateTime(r.waived_at), reason: r.waiver_reason })}</span>}
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex flex-wrap gap-2">
                        {state === "to_validate" && doc && (
                          <>
                            <button type="button" className="btn-outline" disabled={saveDoc.isPending} onClick={() => refuse(r, doc)}>
                              {t("consultations.docs.refuse")}
                            </button>
                            <button type="button" className="btn-accent" disabled={saveDoc.isPending} onClick={() => validate(r, doc)}>
                              <FileCheck2 className="h-4 w-4" />
                              {t("consultations.docs.validate")}
                            </button>
                          </>
                        )}
                        {state !== "to_validate" && state !== "waived" && (
                          <button type="button" className="btn-outline" onClick={() => setAttach(r)}>
                            <FileUp className="h-4 w-4" />
                            {state === "missing" ? t("consultations.docs.attach") : t("consultations.docs.replace")}
                          </button>
                        )}
                        {BLOCKING.includes(state) && (
                          <button type="button" className="btn-ghost" onClick={() => setWaive(r)}>
                            {t("consultations.docs.waive")}
                          </button>
                        )}
                        {state === "waived" && (
                          <button type="button" className="btn-ghost" disabled={saveReq.isPending} onClick={() => saveReq.mutate({ id: r.id, status: "requested", waived_at: null, waiver_reason: "" })}>
                            {t("consultations.docs.unwaive")}
                          </button>
                        )}
                        <button type="button" className="btn-ghost h-10 w-10 px-0 text-bad" aria-label={t("common.remove")} disabled={removeReq.isPending} onClick={() => window.confirm(t("consultations.docs.removeConfirm")) && removeReq.mutate(r.id)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {adding && <RequestModal project={project} partners={(partners.data ?? []).filter((p) => p.kind === "subcontractor" && p.status !== "archived")} onClose={() => setAdding(false)} />}
      {attach && <DocumentModal partnerId={attach.partner_id} partnerName={partnerById.get(attach.partner_id)?.name ?? ""} kind={attach.kind} label={attach.label} requirement={attach} onClose={() => setAttach(null)} />}
      {waive && <WaiverModal requirement={waive} title={kindLabel(waive.kind, waive.label)} onClose={() => setWaive(null)} />}
    </>
  );
}

/** Vue de l'entreprise : tous les documents des sous-traitants, leurs échéances, et ce qui manque sur les chantiers. */
export function OrgCompliance({ orgId }: { orgId: string }) {
  const { canEdit } = useOrg();
  const { userId } = useAuth();
  const docs = usePartnerDocuments(orgId);
  const requirements = useOrgRequirements(orgId);
  const partners = usePartners(orgId);
  const saveDoc = useSavePartnerDocument(orgId);
  const [adding, setAdding] = useState(false);

  const today = todayIso();
  const partnerById = new Map((partners.data ?? []).map((p) => [p.id, p]));
  const subs = (partners.data ?? []).filter((p) => p.kind === "subcontractor" && p.status !== "archived");
  const states = (requirements.data ?? []).map((r) => requirementState(r, docs.data ?? [], today).state);
  const blocking = states.filter((s) => BLOCKING.includes(s)).length;
  const soon = new Date(`${today}T00:00:00`);
  soon.setDate(soon.getDate() + 30);
  const docState = (d: PartnerDocument): ComplianceState => {
    if (d.expires_at && d.expires_at < today) return "expired";
    if (d.status !== "validated") return "to_validate";
    if (d.expires_at && new Date(`${d.expires_at}T00:00:00`) <= soon) return "expiring";
    return "ok";
  };
  const list = (docs.data ?? []).filter((d) => d.status !== "refused").sort((a, b) => (partnerById.get(a.partner_id)?.name ?? "").localeCompare(partnerById.get(b.partner_id)?.name ?? "") || (a.expires_at ?? "9999").localeCompare(b.expires_at ?? "9999"));
  const alerts = list.filter((d) => ["expired", "expiring"].includes(docState(d))).length;

  const newButton = canEdit && subs.length > 0 && (
    <button type="button" className="btn-accent" onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" />
      {t("consultations.docs.addDocument")}
    </button>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">{t("consultations.docs.introOrg")}</p>
        {newButton}
      </div>
      {(blocking > 0 || alerts > 0) && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <span>
            {blocking > 0 && t("consultations.docs.alertBlockingOrg", { n: blocking })} {alerts > 0 && t("consultations.docs.alertExpiringOrg", { n: alerts })}
          </span>
        </div>
      )}
      <ErrorNote error={docs.error ?? requirements.error ?? saveDoc.error} />
      {docs.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="h-8 w-8" />} title={t("consultations.docs.emptyOrg")} body={t("consultations.docs.emptyOrgBody")} action={newButton || undefined} />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((d) => {
            const state = docState(d);
            return (
              <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{partnerById.get(d.partner_id)?.name ?? "—"}</span>
                    <span>{kindLabel(d.kind, d.label)}</span>
                    <Badge tone={COMPLIANCE_TONE[state]}>{t(`consultations.docStates.${state}`)}</Badge>
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                    {d.issued_at && <span>{t("consultations.docs.issuedOn", { date: fmtDate(d.issued_at) })}</span>}
                    <span>{d.expires_at ? t("consultations.docs.expiresOn", { date: fmtDate(d.expires_at) }) : t("consultations.docs.noExpiry")}</span>
                    {d.file_path && (
                      <button type="button" className="underline" onClick={() => openFile(d.file_path!)}>
                        {t("consultations.docs.view")}
                      </button>
                    )}
                    {d.note && <span>{d.note}</span>}
                  </div>
                </div>
                {canEdit && d.status !== "validated" && state !== "expired" && (
                  <button type="button" className="btn-outline" disabled={saveDoc.isPending} onClick={() => saveDoc.mutate({ id: d.id, status: "validated", validated_at: new Date().toISOString(), validated_by: userId } as Partial<PartnerDocument> & { id: string })}>
                    <FileCheck2 className="h-4 w-4" />
                    {t("consultations.docs.validate")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {adding && <DocumentModal partners={subs} onClose={() => setAdding(false)} />}
    </>
  );
}

/** Demander un document à un sous-traitant sur ce chantier. */
function RequestModal({ project, partners, onClose }: { project: Project; partners: Partner[]; onClose: () => void }) {
  const save = useSaveRequirement();
  const [partnerId, setPartnerId] = useState("");
  const [kind, setKind] = useState<string>(DOCUMENT_KINDS[0]);
  const [label, setLabel] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!partnerId) return;
    save.mutate({ project_id: project.id, partner_id: partnerId, kind, label: kind === "other" ? label.trim() : "" }, { onSuccess: onClose });
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("consultations.docs.request")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" form="requirement-form" className="btn-accent" disabled={!partnerId || save.isPending}>
            {save.isPending ? t("common.saving") : t("common.add")}
          </button>
        </>
      }
    >
      <form id="requirement-form" onSubmit={submit} className="space-y-4">
        <Field label={t("consultations.docs.partner")}>
          <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)} required>
            <option value="">{t("consultations.inv.choose")}</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("consultations.docs.kind")}>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`consultations.docKinds.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        {kind === "other" && (
          <Field label={t("consultations.docs.label")}>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </Field>
        )}
        <p className="text-xs text-muted">{t("consultations.docs.requestHint")}</p>
        <ErrorNote error={save.error} />
      </form>
    </Modal>
  );
}

/** Déposer un document reçu du sous-traitant : fichier, dates, puis validation par un responsable. */
function DocumentModal({ partnerId, partnerName, kind: fixedKind, label: fixedLabel, requirement, partners, onClose }: {
  partnerId?: string;
  partnerName?: string;
  kind?: string;
  label?: string;
  requirement?: DocumentRequirement;
  partners?: Partner[];
  onClose: () => void;
}) {
  const org = useCurrentOrg();
  const saveDoc = useSavePartnerDocument(org.id);
  const saveReq = useSaveRequirement();
  const [partner, setPartner] = useState(partnerId ?? "");
  const [kind, setKind] = useState<string>(fixedKind ?? DOCUMENT_KINDS[0]);
  const [label, setLabel] = useState(fixedLabel ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [issued, setIssued] = useState("");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!partner) return;
    setBusy(true);
    setError(null);
    try {
      const file_path = file ? await uploadFile(org.id, null, "documents-sous-traitants", file) : null;
      const doc = await saveDoc.mutateAsync({ partner_id: partner, kind, label: kind === "other" ? label.trim() : "", file_path, issued_at: issued || null, expires_at: expires || null, note: note.trim(), status: "submitted" });
      if (requirement) await saveReq.mutateAsync({ id: requirement.id, status: "submitted", partner_document_id: doc.id });
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={partnerName ? t("consultations.docs.attachTitle", { name: partnerName }) : t("consultations.docs.addDocument")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" form="document-form" className="btn-accent" disabled={!partner || busy}>
            {busy ? t("common.saving") : t("common.save")}
          </button>
        </>
      }
    >
      <form id="document-form" onSubmit={submit} className="space-y-4">
        {!partnerId && (
          <Field label={t("consultations.docs.partner")}>
            <select className="input" value={partner} onChange={(e) => setPartner(e.target.value)} required>
              <option value="">{t("consultations.inv.choose")}</option>
              {(partners ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!fixedKind && (
          <Field label={t("consultations.docs.kind")}>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {DOCUMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`consultations.docKinds.${k}`)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {fixedKind && <p className="text-sm font-medium">{kindLabel(fixedKind, fixedLabel)}</p>}
        {!fixedKind && kind === "other" && (
          <Field label={t("consultations.docs.label")}>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </Field>
        )}
        <Field label={t("consultations.docs.file")} hint={t("consultations.docs.fileHint")}>
          <input type="file" className="block w-full text-sm" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("consultations.docs.issued")}>
            <input type="date" className="input" value={issued} onChange={(e) => setIssued(e.target.value)} />
          </Field>
          <Field label={t("consultations.docs.expires")} hint={t("consultations.docs.expiresHint")}>
            <input type="date" className="input" value={expires} onChange={(e) => setExpires(e.target.value)} />
          </Field>
        </div>
        <Field label={t("common.notes")}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

/** Dérogation (§ 5.6) : démarrer malgré un document manquant ou expiré, avec un motif, horodatée et attribuée à son auteur. */
function WaiverModal({ requirement, title, onClose }: { requirement: DocumentRequirement; title: string; onClose: () => void }) {
  const { userId } = useAuth();
  const save = useSaveRequirement();
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return;
    save.mutate({ id: requirement.id, status: "waived", waived_at: new Date().toISOString(), waived_by: userId, waiver_reason: reason.trim() } as Partial<DocumentRequirement> & { id: string }, { onSuccess: onClose });
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("consultations.docs.waiveTitle", { doc: title })}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" form="waiver-form" className="btn-accent" disabled={reason.trim().length < 5 || save.isPending}>
            {save.isPending ? t("common.saving") : t("consultations.docs.waiveConfirm")}
          </button>
        </>
      }
    >
      <form id="waiver-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">{t("consultations.docs.waiveBody")}</p>
        <Field label={t("consultations.docs.waiveReason")}>
          <textarea className="input h-auto py-2" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required autoFocus />
        </Field>
        <ErrorNote error={save.error} />
      </form>
    </Modal>
  );
}
