/**
 * Dernier compte connu sur cet appareil (identifiant et adresse, rien d'autre). Sert quand le jeton de session a expiré
 * sans réseau : la session est toujours sur l'appareil, mais elle ne peut pas être vérifiée ; l'application ouvre alors
 * les écrans déjà consultés de CE compte, en lecture, jusqu'au retour du réseau. Effacé à la déconnexion.
 */
const KEY = "buildflow.identity";

export interface Identity {
  id: string;
  email: string | null;
}

export function rememberedIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw ? (JSON.parse(raw) as Identity) : null;
    return value && typeof value.id === "string" ? value : null;
  } catch {
    return null;
  }
}

export function rememberIdentity(user: { id: string; email?: string | null }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id: user.id, email: user.email ?? null }));
  } catch {
    // stockage indisponible : pas d'ouverture hors connexion après expiration du jeton
  }
}

export function forgetIdentity() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // rien à effacer
  }
}
