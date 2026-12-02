/** Requêtes du module Suivi (React Query). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run, uploadFile } from "@/lib/db";
import type { Project } from "@/domain/types";
import { t } from "@/i18n";
import { position } from "./punch";
import type { Attendance, ChecklistAnswer, ChecklistItem, ChecklistRun, ChecklistTemplate, JournalEntry, Photo, PhotoRef, ProgressLine, ProgressStatement, Reception, Reserve, Signature } from "./types";

const userId = async () => (await supabase.auth.getSession()).data.session?.user.id ?? null;

// ----- Photos (table documents, catégorie « photo », rattachées par ref_type / ref_id) -----
const PHOTO_COLUMNS = "id, project_id, title, comment, file_path, mime_type, taken_at, latitude, longitude, room, ref_type, ref_id, created_at";

export const usePhotos = (projectId: string, refTypes: PhotoRef[]) =>
  useQuery({
    queryKey: ["suivi_photos", projectId, refTypes.join(",")],
    queryFn: () => run<Photo[]>(supabase.from("documents").select(PHOTO_COLUMNS).eq("project_id", projectId).eq("category", "photo").in("ref_type", refTypes).order("created_at")),
  });

export interface AddPhotoInput {
  file: File;
  refType: PhotoRef;
  refId: string;
  room?: string;
  title?: string;
  lotId?: string | null;
}

/** Dépose une photo dans le bucket puis l'inscrit dans les documents du chantier : datée, et localisée si l'appareil le permet. */
export function useAddPhoto(project: Project) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, refType, refId, room, title, lotId }: AddPhotoInput) => {
      const [path, where] = await Promise.all([uploadFile(project.org_id, project.id, `suivi/${refType}`, file), position()]);
      return run<Photo>(
        supabase
          .from("documents")
          .insert({
            project_id: project.id,
            lot_id: lotId ?? null,
            category: "photo",
            title: title || file.name,
            file_path: path,
            mime_type: file.type || "",
            size_bytes: file.size,
            taken_at: new Date(file.lastModified || Date.now()).toISOString(),
            latitude: where?.latitude ?? null,
            longitude: where?.longitude ?? null,
            room: room ?? "",
            ref_type: refType,
            ref_id: refId,
          })
          .select(PHOTO_COLUMNS)
          .single(),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suivi_photos", project.id] });
      qc.invalidateQueries({ queryKey: ["documents", project.id] });
    },
  });
}

export function useDeletePhoto(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("documents").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suivi_photos", projectId] }),
  });
}

// ----- Journal de chantier (§ 7.1) -----
export const useJournal = (projectId: string) =>
  useQuery({ queryKey: ["journal_entries", projectId], queryFn: () => run<JournalEntry[]>(supabase.from("journal_entries").select("*").eq("project_id", projectId).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(200)) });

export function useSaveJournalEntry(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    // newId : identifiant choisi par l'appareil pour une nouvelle entrée. Si la réponse se perd, la même entrée peut
    // repartir par la file d'envoi (src/modules/suivi/offline.ts) sans créer de doublon.
    mutationFn: async ({ id, newId, ...values }: Partial<JournalEntry> & { entry_date: string; body: string; newId?: string }) =>
      id
        ? run<JournalEntry>(supabase.from("journal_entries").update(values).eq("id", id).select().single())
        : run<JournalEntry>(supabase.from("journal_entries").insert({ ...values, ...(newId ? { id: newId } : {}), project_id: projectId, author_id: await userId(), source: "app" }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["journal_entries", projectId] }),
  });
}

/** Validation ou refus d'une entrée par un chef de chantier ou un administrateur. */
export function useSetJournalStatus(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "validated" | "rejected" | "submitted" }) =>
      run(
        supabase
          .from("journal_entries")
          .update({ status, validated_by: status === "validated" ? await userId() : null, validated_at: status === "validated" ? new Date().toISOString() : null })
          .eq("id", id),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["journal_entries", projectId] }),
  });
}

export function useDeleteJournalEntry(projectId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => run(supabase.from("journal_entries").delete().eq("id", id)), onSuccess: () => qc.invalidateQueries({ queryKey: ["journal_entries", projectId] }) });
}

// ----- États d'avancement (§ 7.2) -----
export const useStatements = (projectId: string) =>
  useQuery({ queryKey: ["progress_statements", projectId], queryFn: () => run<ProgressStatement[]>(supabase.from("progress_statements").select("*").eq("project_id", projectId).order("number", { ascending: false })) });

export const useProgressLines = (projectId: string) =>
  useQuery({ queryKey: ["progress_lines", projectId], queryFn: () => run<ProgressLine[]>(supabase.from("progress_lines").select("*").eq("project_id", projectId)) });

function useInvalidateProgress(projectId: string) {
  const qc = useQueryClient();
  return () => {
    for (const key of ["progress_statements", "progress_lines", "items"]) qc.invalidateQueries({ queryKey: [key, projectId] });
  };
}

export interface StatementInput {
  id?: string;
  period_end: string;
  partner_id: string | null;
  note: string;
  status: "draft" | "declared";
  declaredByName: string;
  lines: { item_id: string; previous_pct: number; declared_pct: number }[];
}

/** Crée un état (numéro suivant du chantier) ou remplace les lignes d'un état encore modifiable. */
export function useSaveStatement(projectId: string) {
  const invalidate = useInvalidateProgress(projectId);
  return useMutation({
    mutationFn: async ({ id, lines, declaredByName, ...values }: StatementInput) => {
      let statement: ProgressStatement;
      if (id) {
        statement = await run<ProgressStatement>(supabase.from("progress_statements").update(values).eq("id", id).in("status", ["draft", "declared"]).select().single());
        await run(supabase.from("progress_lines").delete().eq("statement_id", id));
      } else {
        const last = await run<{ number: number }[]>(supabase.from("progress_statements").select("number").eq("project_id", projectId).order("number", { ascending: false }).limit(1));
        statement = await run<ProgressStatement>(
          supabase
            .from("progress_statements")
            .insert({ ...values, project_id: projectId, number: (last[0]?.number ?? 0) + 1, declared_by: await userId(), declared_by_name: declaredByName })
            .select()
            .single(),
        );
      }
      if (lines.length) await run(supabase.from("progress_lines").insert(lines.map((l) => ({ ...l, statement_id: statement.id, project_id: projectId }))));
      return statement;
    },
    onSettled: invalidate,
  });
}

/** Le chef de chantier corrige le pourcentage retenu d'une ligne avant de valider. */
export function useSetValidatedPct(projectId: string) {
  const invalidate = useInvalidateProgress(projectId);
  return useMutation({
    mutationFn: ({ lineId, pct }: { lineId: string; pct: number | null }) => run(supabase.from("progress_lines").update({ validated_pct: pct }).eq("id", lineId)),
    onSuccess: invalidate,
  });
}

/** Circuit : validate (chef de chantier), control (administrateur, avant facturation), reject. */
export function useDecideStatement(projectId: string) {
  const invalidate = useInvalidateProgress(projectId);
  return useMutation({
    mutationFn: ({ id, step, note }: { id: string; step: "validate" | "control" | "reject"; note?: string }) => run(supabase.rpc("progress_statement_decide", { p_statement: id, p_step: step, p_note: note?.trim() ? note.trim() : null })),
    onSettled: invalidate,
  });
}

export function useDeleteStatement(projectId: string) {
  const invalidate = useInvalidateProgress(projectId);
  return useMutation({ mutationFn: (id: string) => run(supabase.from("progress_statements").delete().eq("id", id).in("status", ["draft", "declared", "rejected"])), onSuccess: invalidate });
}

// ----- Réserves (§ 7.3) -----
export const useReserves = (projectId: string) =>
  useQuery({ queryKey: ["reserves", projectId], queryFn: () => run<Reserve[]>(supabase.from("reserves").select("*").eq("project_id", projectId).order("number", { ascending: false })) });

export function useSaveReserve(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Reserve> & { title: string }) =>
      id
        ? run<Reserve>(supabase.from("reserves").update(values).eq("id", id).select().single())
        : run<Reserve>(supabase.from("reserves").insert({ ...values, project_id: projectId, detected_by: await userId() }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reserves", projectId] }),
  });
}

/** Étapes d'une réserve : corrigée (avec note), levée (validée par l'entreprise), rouverte, refusée, abandonnée. */
export function useReserveStep(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ reserve, step, note }: { reserve: Reserve; step: "fixed" | "lifted" | "reopen" | "rejected" | "cancelled"; note?: string }) => {
      const patch: Partial<Reserve> =
        step === "fixed"
          ? { status: "fixed", fixed_at: new Date().toISOString(), fixed_note: note ?? "" }
          : step === "lifted"
            ? { status: "lifted", lifted_by: await userId(), lifted_at: new Date().toISOString() }
            : step === "reopen"
              ? { status: reserve.assigned_partner_id ? "assigned" : "open", fixed_at: null, fixed_note: note ? `${reserve.fixed_note}\n${note}`.trim() : reserve.fixed_note, lifted_by: null, lifted_at: null }
              : { status: step };
      return run(supabase.from("reserves").update(patch).eq("id", reserve.id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reserves", projectId] }),
  });
}

// ----- Réceptions (§ 7.4) -----
export const useReceptions = (projectId: string) =>
  useQuery({ queryKey: ["receptions", projectId], queryFn: () => run<Reception[]>(supabase.from("receptions").select("*").eq("project_id", projectId).order("reception_date", { ascending: false }).order("created_at", { ascending: false })) });

export function useSaveReception(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Reception> & { kind: Reception["kind"] }) =>
      id
        ? run<Reception>(supabase.from("receptions").update(values).eq("id", id).select().single())
        : run<Reception>(supabase.from("receptions").insert({ ...values, project_id: projectId, created_by: await userId() }).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["receptions", projectId] }),
  });
}

/** Ajoute une signature au PV ; le PV est signé quand toutes les parties attendues ont signé. */
export function useSignReception(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reception, signature, expected }: { reception: Reception; signature: Signature; expected: Signature["role"][] }) => {
      const signatures = [...(reception.signatures ?? []).filter((s) => s.role !== signature.role), signature];
      const complete = expected.every((role) => signatures.some((s) => s.role === role));
      return run(supabase.from("receptions").update({ signatures, status: complete ? "signed" : "to_sign" }).eq("id", reception.id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["receptions", projectId] }),
  });
}

export function useDeleteReception(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("receptions").delete().eq("id", id).eq("status", "draft")),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["receptions", projectId] });
      qc.invalidateQueries({ queryKey: ["reserves", projectId] });
    },
  });
}

// ----- Check-lists (§ 7.5) -----
export const useChecklistTemplates = (orgId: string) =>
  useQuery({ queryKey: ["checklist_templates", orgId], queryFn: () => run<ChecklistTemplate[]>(supabase.from("checklist_templates").select("*").eq("org_id", orgId).eq("active", true).order("name")) });

export function useSaveChecklistTemplate(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: { id?: string; name: string; stage: string; trade_id: string | null; items: ChecklistItem[]; active?: boolean }) =>
      id ? run(supabase.from("checklist_templates").update(values).eq("id", id)) : run(supabase.from("checklist_templates").insert({ ...values, org_id: orgId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checklist_templates", orgId] }),
  });
}

export const useChecklistRuns = (projectId: string) =>
  useQuery({ queryKey: ["checklist_runs", projectId], queryFn: () => run<ChecklistRun[]>(supabase.from("checklist_runs").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) });

export function useStartChecklist(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ template, lotId, taskId }: { template: ChecklistTemplate; lotId: string | null; taskId: string | null }) =>
      run<ChecklistRun>(
        supabase
          .from("checklist_runs")
          .insert({ project_id: projectId, template_id: template.id, lot_id: lotId, task_id: taskId, name: template.stage ? `${template.name} — ${template.stage}` : template.name, answers: template.items.map((i) => ({ ...i, done: false, document_id: null, done_by: "", done_at: null, note: "" })) })
          .select()
          .single(),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checklist_runs", projectId] }),
  });
}

export function useSaveChecklistRun(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: { id: string; answers?: ChecklistAnswer[]; status?: ChecklistRun["status"]; completed_at?: string | null; waiver_reason?: string; waive?: boolean }) => {
      const { waive, ...rest } = values;
      const patch = waive ? { ...rest, status: "waived" as const, waived_by: await userId(), waived_at: new Date().toISOString() } : rest;
      return run(supabase.from("checklist_runs").update(patch).eq("id", id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checklist_runs", projectId] }),
  });
}

export function useDeleteChecklistRun(projectId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => run(supabase.from("checklist_runs").delete().eq("id", id)), onSuccess: () => qc.invalidateQueries({ queryKey: ["checklist_runs", projectId] }) });
}

// ----- Présences -----
export const useAttendance = (projectId: string) =>
  useQuery({ queryKey: ["attendance", projectId], queryFn: () => run<Attendance[]>(supabase.from("attendance").select("*").eq("project_id", projectId).order("check_in", { ascending: false }).limit(1000)) });

/** Jeton du QR code de pointage du chantier (créé à la première demande). Le lien à afficher : /pointage/<jeton>. */
export const useAttendanceQr = (projectId: string, enabled: boolean) =>
  useQuery({ queryKey: ["attendance_qr", projectId], enabled, staleTime: Infinity, queryFn: () => run<string>(supabase.rpc("attendance_qr_code", { p_project: projectId })) });

/** Nouveau QR code : l'affiche en place cesse de fonctionner. */
export function useRenewAttendanceQr(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => run<string>(supabase.rpc("attendance_qr_code", { p_project: projectId, p_renew: true })),
    onSuccess: (code) => qc.setQueryData(["attendance_qr", projectId], code),
  });
}

/** Position du chantier : sert à contrôler qu'un pointage est fait sur place. */
export const useSitePosition = (projectId: string) =>
  useQuery({
    queryKey: ["project_position", projectId],
    queryFn: () => run<{ latitude: number | null; longitude: number | null } | null>(supabase.from("projects").select("latitude, longitude").eq("id", projectId).maybeSingle()),
  });

/** Enregistre la position de l'appareil comme position du chantier (à faire sur place), ou l'efface. */
export function useSetSitePosition(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (clear: boolean) => {
      const where = clear ? null : await position();
      if (!clear && !where) throw new Error(t("suivi.attendance.qr.positionDenied"));
      return run(supabase.from("projects").update({ latitude: where?.latitude ?? null, longitude: where?.longitude ?? null }).eq("id", projectId));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["project_position", projectId] }),
  });
}

export function useSaveAttendance(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...values }: Partial<Attendance> & { check_in: string }) =>
      id ? run(supabase.from("attendance").update(values).eq("id", id)) : run(supabase.from("attendance").insert({ ...values, project_id: projectId, method: "manual" })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance", projectId] }),
  });
}

export function useDeleteAttendance(projectId: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => run(supabase.from("attendance").delete().eq("id", id)), onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance", projectId] }) });
}
