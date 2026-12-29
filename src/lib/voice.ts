/**
 * Assistant vocal : un message dicté (ou un enregistrement importé) est déposé dans le dossier « voix » du chantier,
 * transcrit sur le serveur puis mis au propre. L'original et sa transcription brute restent consultables.
 * Le même service rédige le brouillon d'un devis à partir de notes de visite (askVoiceService, route « devis »).
 * Service : deploy/supabase/voice/server.mjs (route /voice/v1/ de l'API).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiKey, apiUrl, supabase } from "./supabase";
import { run, uploadFile } from "./db";

/** À quoi sert le message : présentation d'un appel d'offres, ou notes de visite (et consignes) pour un devis. */
export type VoiceContext = "tender_presentation" | "quote_notes";

export interface VoiceNote {
  id: string;
  org_id: string;
  project_id: string;
  context: VoiceContext;
  tender_id: string | null;
  file_path: string;
  mime_type: string;
  file_size: number;
  duration_seconds: number | null;
  /** Transcription brute, mot pour mot. */
  transcript: string;
  /** Texte mis au propre (ou la transcription, quand l'assistant de rédaction n'a pas répondu). */
  text: string;
  status: "pending" | "done" | "raw" | "empty" | "failed";
  error: string;
  created_by: string | null;
  created_at: string;
}

/** Ce que l'assistant sait du contexte pour rétablir les termes déformés par la transcription. */
export interface VoiceHint {
  lot?: string;
  title?: string;
  items?: string[];
}

const EXTENSIONS: [string, string][] = [
  ["webm", "webm"],
  ["mp4", "m4a"],
  ["m4a", "m4a"],
  ["aac", "m4a"],
  ["ogg", "ogg"],
  ["mpeg", "mp3"],
  ["mp3", "mp3"],
  ["wav", "wav"],
];

/** Format d'enregistrement que ce navigateur sait produire. */
export function recordingMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

export const canRecord = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** Refus du service, avec son motif quand il en donne un (« unconfigured », « capped ») et le code HTTP. */
export class VoiceServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Appel d'une route du service, avec le jeton de l'utilisateur. */
export async function askVoiceService<T>(route: "dicter" | "devis", body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Connexion requise.");
  const r = await fetch(`${apiUrl}/voice/v1/${route}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, apikey: apiKey, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await r.json().catch(() => null);
  if (!r.ok) throw new VoiceServiceError(payload?.error ?? payload?.message ?? `Assistant vocal indisponible (${r.status}).`, r.status, payload?.code);
  return payload as T;
}

const call = (body: Record<string, unknown>) => askVoiceService<VoiceNote>("dicter", body);

/** État du service : `redaction` = l'assistant de rédaction est branché ; `devis` absent = service d'avant la rédaction des devis. */
export interface VoiceHealth {
  redaction: boolean;
  devis?: boolean;
}

/** Ce que le service sait faire sur ce serveur (null : il ne répond pas). */
export function useVoiceService() {
  return useQuery({
    queryKey: ["voice", "sante"],
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<VoiceHealth | null> => {
      try {
        const r = await fetch(`${apiUrl}/voice/v1/sante`, { headers: { apikey: apiKey } });
        return r.ok ? ((await r.json()) as VoiceHealth) : null;
      } catch {
        return null;
      }
    },
  });
}

export interface DictateInput {
  orgId: string;
  projectId: string;
  context: VoiceContext;
  tenderId?: string | null;
  audio: Blob;
  /** Nom d'origine d'un enregistrement importé (pour son extension). */
  fileName?: string;
  durationSeconds?: number | null;
  hint?: VoiceHint;
}

/** Dépose l'enregistrement, puis demande sa transcription et sa mise au propre. */
export async function dictate({ orgId, projectId, context, tenderId, audio, fileName, durationSeconds, hint }: DictateInput): Promise<VoiceNote> {
  const type = audio.type || "audio/webm";
  const source = `${type} ${fileName ?? ""}`.toLowerCase();
  const ext = EXTENSIONS.find(([k]) => source.includes(k))?.[1] ?? "webm";
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  const file = new File([audio], `message-${stamp}.${ext}`, { type });
  const path = await uploadFile(orgId, projectId, "voix", file);
  return call({ path, context, tender_id: tenderId ?? null, mime_type: type, file_size: file.size, duration_seconds: durationSeconds ?? null, hint });
}

/** Reprend un message dont la transcription a échoué. */
export const retryVoiceNote = (id: string, hint?: VoiceHint) => call({ id, hint });

/** Messages d'origine d'un appel d'offres. */
export function useTenderVoiceNotes(tenderId: string | null | undefined) {
  return useQuery({
    queryKey: ["voice_notes", "tender", tenderId],
    enabled: !!tenderId,
    queryFn: () => run<VoiceNote[]>(supabase.from("voice_notes").select("*").eq("tender_id", tenderId!).order("created_at", { ascending: false })),
  });
}

/** Rattache à l'appel d'offres les messages dictés avant sa création. */
export function useAttachVoiceNotes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, tenderId }: { ids: string[]; tenderId: string }) => run(supabase.from("voice_notes").update({ tender_id: tenderId }).in("id", ids)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["voice_notes"] }),
  });
}
