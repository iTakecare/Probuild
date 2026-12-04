/**
 * Client Supabase de BuildFlow. Une seule couche de données : l'API auto-hébergée (pas de mode démonstration local).
 * En développement, copier .env.example en .env.local (URL de l'API et clé publique).
 */
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Faux tant que les variables VITE_SUPABASE_* manquent : l'écran de connexion l'explique. */
export const supabaseConfigured = !!(url && key);

/** Adresse de l'API (les services maison, comme l'assistant vocal, sont derrière la même passerelle). */
export const apiUrl = (url ?? "").replace(/\/$/, "");
/** Clé publique de l'API. */
export const apiKey = key ?? "";

export const supabase = createClient(url || "http://localhost:54321", key || "missing-key", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Nom du bucket privé des fichiers de chantier. Chemin : <org_id>/<project_id ou _org>/<dossier>/<fichier>. */
export const FILES_BUCKET = "chantiers";
