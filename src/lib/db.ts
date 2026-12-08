/**
 * Accès aux données : petites aides autour de supabase-js. Convention (docs/MODULES.md) :
 * chaque module écrit ses requêtes dans src/modules/<module>/api.ts avec ces aides et React Query.
 */
import type { PostgrestError } from "@supabase/supabase-js";
import { FILES_BUCKET, supabase } from "@/lib/supabase";

export class DbError extends Error {
  code?: string;
  constructor(e: PostgrestError | { message: string; code?: string }) {
    super(e.message);
    this.code = e.code;
  }
}

/** Attend une requête supabase-js et rend ses données, ou lève une DbError. */
export async function run<T>(query: PromiseLike<{ data: T | null; error: PostgrestError | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new DbError(error);
  return data as T;
}

/** Message lisible d'une erreur quelconque (affichage). */
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
}

/** Dépose un fichier dans le bucket des chantiers et rend son chemin. */
export async function uploadFile(orgId: string, projectId: string | null, folder: string, file: File): Promise<string> {
  const safe = file.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
  const path = `${orgId}/${projectId ?? "_org"}/${folder}/${crypto.randomUUID()}-${safe}`;
  const { error } = await supabase.storage.from(FILES_BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (error) throw new DbError({ message: error.message });
  return path;
}

/** Retire des fichiers du bucket, par paquets. Rend le nombre de fichiers qui n'ont pas pu être retirés. */
export async function removeFiles(paths: string[]): Promise<number> {
  let left = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    const { error } = await supabase.storage.from(FILES_BUCKET).remove(batch);
    if (error) left += batch.length;
  }
  return left;
}

/** Lien temporaire (1 h) vers un fichier du bucket. */
export async function fileUrl(path: string, seconds = 3600): Promise<string> {
  const { data, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrl(path, seconds);
  if (error || !data) throw new DbError({ message: error?.message ?? "Fichier introuvable" });
  return data.signedUrl;
}
