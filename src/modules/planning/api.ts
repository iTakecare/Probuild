/** Requêtes du module Planning (React Query). Toute modification de dates passe par un glissement tracé. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import type { Project } from "@/domain/types";
import type { CascadeResult, TemplateTask } from "./calc";
import { confirmationDue, durationOf, scheduleTemplate } from "./calc";
import type { ChangeKind, PartnerUnavailability, Phase, ScheduleChange, ScheduleDependency, ScheduleTask, ScheduleTemplate, TaskDraft } from "./types";

// ----- Lecture -----
export const useScheduleTasks = (projectId: string) =>
  useQuery({ queryKey: ["schedule_tasks", projectId], queryFn: () => run<ScheduleTask[]>(supabase.from("schedule_tasks").select("*").eq("project_id", projectId).order("start_date").order("position")) });

export const useDependencies = (projectId: string) =>
  useQuery({ queryKey: ["schedule_dependencies", projectId], queryFn: () => run<ScheduleDependency[]>(supabase.from("schedule_dependencies").select("*").eq("project_id", projectId)) });

export const usePhases = (projectId: string) =>
  useQuery({ queryKey: ["phases", projectId], queryFn: () => run<Phase[]>(supabase.from("phases").select("*").eq("project_id", projectId).order("position")) });

export const useScheduleChanges = (projectId: string) =>
  useQuery({ queryKey: ["schedule_changes", projectId], queryFn: () => run<ScheduleChange[]>(supabase.from("schedule_changes").select("*").eq("project_id", projectId).order("created_at", { ascending: false }).limit(100)) });

/** Toutes les tâches de l'entreprise (vue multi-chantiers). */
export const useOrgScheduleTasks = (orgId: string) =>
  useQuery({ queryKey: ["schedule_tasks", "org", orgId], queryFn: () => run<ScheduleTask[]>(supabase.from("schedule_tasks").select("*").eq("org_id", orgId).neq("status", "cancelled").order("start_date")) });

export const useUnavailabilities = (orgId: string) =>
  useQuery({ queryKey: ["partner_unavailabilities", orgId], queryFn: () => run<PartnerUnavailability[]>(supabase.from("partner_unavailabilities").select("*").eq("org_id", orgId).order("date_from")) });

export const useTemplates = (orgId: string) =>
  useQuery({ queryKey: ["schedule_templates", orgId], queryFn: () => run<ScheduleTemplate[]>(supabase.from("schedule_templates").select("*").eq("org_id", orgId).order("name")) });

function useInvalidate(projectId: string) {
  const qc = useQueryClient();
  return () => {
    for (const key of ["schedule_tasks", "schedule_dependencies", "schedule_changes", "phases"]) qc.invalidateQueries({ queryKey: [key, projectId] });
    qc.invalidateQueries({ queryKey: ["schedule_tasks", "org"] });
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["projects"] });
  };
}

// ----- Tâches -----
export interface SaveTaskInput {
  task: TaskDraft;
  /** Tâches dont celle-ci dépend (remplace la liste existante) */
  dependencies?: { depends_on_id: string; lag_days: number }[];
}

/**
 * Crée une tâche, ou enregistre ce qui ne touche pas aux dates d'une tâche existante.
 * Les dates d'une tâche existante ne changent que par un glissement (useApplyShift).
 */
export function useSaveTask(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: async ({ task, dependencies }: SaveTaskInput) => {
      const { id, org_id: _org, ...values } = task;
      void _org;
      let saved: ScheduleTask;
      if (id) {
        const { start_date: _s, end_date: _e, duration_days: _d, ...rest } = values;
        void _s, void _e, void _d;
        saved = await run<ScheduleTask>(supabase.from("schedule_tasks").update(rest).eq("id", id).select().single());
      } else {
        saved = await run<ScheduleTask>(supabase.from("schedule_tasks").insert({ ...values, duration_days: values.is_milestone ? 1 : durationOf(values.start_date, values.end_date) }).select().single());
      }
      if (dependencies) {
        await run(supabase.from("schedule_dependencies").delete().eq("task_id", saved.id));
        if (dependencies.length) await run(supabase.from("schedule_dependencies").insert(dependencies.map((d) => ({ ...d, task_id: saved.id, project_id: projectId }))));
      }
      return saved;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteTask(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({ mutationFn: (id: string) => run(supabase.from("schedule_tasks").delete().eq("id", id)), onSuccess: invalidate });
}

export function useSavePhase(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: ({ id, ...values }: { id?: string; name: string; position?: number }) =>
      id ? run<Phase>(supabase.from("phases").update(values).eq("id", id).select().single()) : run<Phase>(supabase.from("phases").insert({ ...values, project_id: projectId }).select().single()),
    onSuccess: invalidate,
  });
}

// ----- Glissements -----
export interface ShiftInput {
  task: ScheduleTask;
  result: CascadeResult;
  reason: string;
  kind: ChangeKind;
  requestedByName: string;
  /** Vrai : la proposition est validée et publiée tout de suite par la personne qui la saisit. Faux : elle attend une validation. */
  publish: boolean;
}

/** Enregistre un glissement (toujours tracé) et, si demandé, le valide : les dates ne changent qu'à la validation. */
export function useApplyShift(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: async ({ task, result, reason, kind, requestedByName, publish }: ShiftInput) => {
      const own = result.shifts.find((s) => s.task_id === task.id);
      const { data: auth } = await supabase.auth.getUser();
      const change = await run<ScheduleChange>(
        supabase
          .from("schedule_changes")
          .insert({
            project_id: projectId,
            task_id: task.id,
            kind,
            reason,
            requested_by: auth.user?.id ?? null,
            requested_by_name: requestedByName,
            old_start: task.start_date,
            old_end: task.end_date,
            new_start: own?.new_start ?? task.start_date,
            new_end: own?.new_end ?? task.end_date,
            impact: result.shifts.filter((s) => s.task_id !== task.id),
            old_project_end: result.old_project_end,
            new_project_end: result.new_project_end,
            status: "proposed",
          })
          .select()
          .single(),
      );
      if (publish) await run(supabase.rpc("schedule_decide_change", { p_change: change.id, p_decision: "validated", p_note: "", p_kind: "user" }));
      return change;
    },
    onSettled: invalidate,
  });
}

export function useDecideChange(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "validated" | "refused" | "cancelled"; note: string }) =>
      run(supabase.rpc("schedule_decide_change", { p_change: id, p_decision: decision, p_note: note, p_kind: "user" })),
    onSettled: invalidate,
  });
}

// ----- Confirmation de venue -----
export function useSetConfirmation(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: ({ task, status, byName, delayDays }: { task: ScheduleTask; status: "pending" | "confirmed" | "refused" | "none"; byName?: string; delayDays: number }) =>
      run(
        supabase
          .from("schedule_tasks")
          .update({
            confirmation_status: status,
            confirmation_due: status === "none" ? null : (task.confirmation_due ?? confirmationDue(task.start_date, delayDays)),
            confirmed_at: status === "confirmed" || status === "refused" ? new Date().toISOString() : null,
            confirmed_by_name: status === "confirmed" || status === "refused" ? (byName ?? "") : "",
          })
          .eq("id", task.id),
      ),
    onSuccess: invalidate,
  });
}

/** Demande la confirmation de toutes les tâches à venir qui ont un sous-traitant et n'ont pas encore de demande. */
export function useRequestAllConfirmations(projectId: string) {
  const invalidate = useInvalidate(projectId);
  return useMutation({
    mutationFn: async ({ tasks, delayDays }: { tasks: ScheduleTask[]; delayDays: number }) => {
      for (const t of tasks) {
        await run(supabase.from("schedule_tasks").update({ confirmation_status: "pending", confirmation_due: confirmationDue(t.start_date, delayDays) }).eq("id", t.id));
      }
      return tasks.length;
    },
    onSuccess: invalidate,
  });
}

// ----- Indisponibilités (anonymes : ni où, ni pour qui) -----
export function useSaveUnavailability(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { partner_id: string; date_from: string; date_to: string }) => run(supabase.from("partner_unavailabilities").insert({ ...v, org_id: orgId, source: "declared" })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partner_unavailabilities", orgId] }),
  });
}
export function useDeleteUnavailability(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("partner_unavailabilities").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["partner_unavailabilities", orgId] }),
  });
}

// ----- Modèles de planning -----
export function useSaveTemplate(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; tasks: TemplateTask[] }) => run(supabase.from("schedule_templates").insert({ ...v, org_id: orgId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedule_templates", orgId] }),
  });
}
export function useDeleteTemplate(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => run(supabase.from("schedule_templates").delete().eq("id", id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["schedule_templates", orgId] }),
  });
}

/** Pose un modèle sur un chantier vide de tâches : tâches, étapes et dépendances, à partir d'une date de début. */
export function useApplyTemplate(project: Project) {
  const invalidate = useInvalidate(project.id);
  return useMutation({
    mutationFn: async ({ template, start, lotByTrade }: { template: ScheduleTemplate; start: string; lotByTrade: Record<string, string> }) => {
      const dates = scheduleTemplate(template.tasks, start);
      const phaseNames = [...new Set(template.tasks.map((t) => t.phase).filter((p): p is string => !!p))];
      const phases = phaseNames.length ? await run<Phase[]>(supabase.from("phases").insert(phaseNames.map((name, position) => ({ name, position, project_id: project.id }))).select()) : [];
      const created = await run<ScheduleTask[]>(
        supabase
          .from("schedule_tasks")
          .insert(
            template.tasks.map((t, i) => ({
              project_id: project.id,
              name: t.name,
              ...dates[i],
              is_milestone: !!t.is_milestone,
              lot_id: t.trade_key ? (lotByTrade[t.trade_key] ?? null) : null,
              phase_id: phases.find((p) => p.name === t.phase)?.id ?? null,
              position: i,
            })),
          )
          .select(),
      );
      // L'insertion rend les lignes dans l'ordre envoyé ; on s'appuie sur la position pour rester sûr.
      const byPosition = new Map(created.map((c) => [c.position, c.id]));
      const deps = template.tasks.flatMap((t, i) => t.depends_on.filter((d) => d >= 0 && d < i).map((d) => ({ task_id: byPosition.get(i)!, depends_on_id: byPosition.get(d)!, lag_days: t.lag_days, project_id: project.id })));
      if (deps.length) await run(supabase.from("schedule_dependencies").insert(deps));
      return created.length;
    },
    onSuccess: invalidate,
  });
}
