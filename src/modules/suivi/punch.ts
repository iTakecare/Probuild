/**
 * Pointage par le QR code du chantier (§ 5.5) : appels au serveur et mémoire de l'appareil.
 *
 * Les appels passent par les fonctions token_attendance_* (lien à jeton), avec le compte de la personne si elle est
 * reconnue sur le chantier, sans compte sinon. Chaque pointage porte un identifiant créé ici : le renvoyer ne crée
 * jamais de doublon, ce qui permet de le garder sur l'appareil quand le réseau manque (src/lib/offline/outbox.ts).
 */
const API = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? "";

export interface PunchInfo {
  project: { id: string; name: string; city: string; address: string };
  organization: { name: string } | null;
  /** Compte reconnu sur ce chantier (équipe ou intervenant), sinon null : la personne donne son nom */
  me: { name: string; company: string; kind: "team" | "member" } | null;
  /** Arrivée en cours de cette personne (ou de cet appareil) */
  open: { id: string; check_in: string; worker_name: string; company_name: string } | null;
  has_position: boolean;
  closed: boolean;
  server_time: string;
}

export interface PunchPayload {
  token: string;
  action: "in" | "out";
  /** Heure de l'appareil au moment du geste */
  at: string;
  device: string;
  name: string;
  company: string;
  latitude: number | null;
  longitude: number | null;
}

export interface PunchResult {
  id: string;
  action: "in" | "out";
  check_in: string;
  check_out: string | null;
  worker_name: string;
  already: boolean;
}

/** Refus du serveur (lien révoqué, chantier clôturé, aucune arrivée à clôturer…) : réessayer ne changerait rien. */
export class PunchRefused extends Error {}

async function call<T>(fn: string, args: Record<string, unknown>, accessToken: string | null): Promise<T> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 12_000);
  let res: Response;
  try {
    res = await fetch(`${API}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: KEY, Authorization: `Bearer ${accessToken ?? KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: ctl.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (res.ok) return body as T;
  const err = (body ?? {}) as { message?: string; code?: string };
  // Jeton de session expiré : ce n'est pas un refus du pointage, il repartira avec un jeton neuf.
  const sessionExpired = res.status === 401 && /^PGRST30/.test(err.code ?? "");
  if (res.status >= 400 && res.status < 500 && !sessionExpired && res.status !== 408 && res.status !== 429) throw new PunchRefused(err.message || `Refus (${res.status})`);
  throw new Error(err.message || `Serveur indisponible (${res.status})`);
}

export const fetchPunchInfo = (token: string, accessToken: string | null) => call<PunchInfo>("token_attendance_info", { p_token: token, p_device: deviceId() }, accessToken);

/** Envoie un pointage. clientId : identifiant du geste, le même à chaque renvoi. */
export const sendPunch = (p: PunchPayload, clientId: string, accessToken: string | null) =>
  call<PunchResult>(
    "token_attendance_punch",
    { p_token: p.token, p_action: p.action, p_client_id: clientId, p_at: p.at, p_device: p.device, p_worker_name: p.name, p_company: p.company, p_latitude: p.latitude, p_longitude: p.longitude },
    accessToken,
  );

// ----- Mémoire de l'appareil (confort : rien ici ne fait foi, le serveur reste la référence) -----

export function newId(): string {
  const c: Crypto = crypto;
  // randomUUID n'existe que sur une page servie en HTTPS (ou en local).
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const read = <T>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // stockage indisponible : la page marche, sans mémoire
  }
};

/** Identifiant de l'appareil : retrouve l'arrivée d'une personne sans compte quand elle pointe son départ. */
export function deviceId(): string {
  const known = read<string>("buildflow.device");
  if (known && typeof known === "string") return known;
  const id = newId();
  write("buildflow.device", id);
  return id;
}

export interface Who {
  name: string;
  company: string;
}
export const rememberedWho = (): Who => read<Who>("buildflow.punch.who") ?? { name: "", company: "" };
export const rememberWho = (who: Who) => write("buildflow.punch.who", who);

/** Ce que l'appareil sait d'un lien de pointage : sert quand le réseau manque. */
export interface LocalPunch {
  userId: string | null;
  info: Pick<PunchInfo, "project" | "organization" | "me"> | null;
  /** Arrivée en cours connue de l'appareil */
  open: { at: string } | null;
}
const localKey = (token: string) => `buildflow.punch.${token.slice(0, 16)}`;
export const readLocalPunch = (token: string): LocalPunch | null => read<LocalPunch>(localKey(token));
export const writeLocalPunch = (token: string, value: LocalPunch) => write(localKey(token), value);

/** À la déconnexion : l'appareil oublie ce qu'il savait des pointages faits sous un compte (un appareil peut être partagé). */
export function forgetAccountPunches() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith("buildflow.punch.") || key === "buildflow.punch.who") continue;
      if (read<LocalPunch>(key)?.userId) localStorage.removeItem(key);
    }
  } catch {
    // stockage indisponible
  }
}

/** Position de l'appareil si la personne l'autorise : un contrôle, jamais une condition (3 secondes au plus). */
export function position(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 3000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        window.clearTimeout(timer);
        resolve({ latitude: Number(p.coords.latitude.toFixed(6)), longitude: Number(p.coords.longitude.toFixed(6)) });
      },
      () => {
        window.clearTimeout(timer);
        resolve(null);
      },
      { maximumAge: 60_000, timeout: 2500 },
    );
  });
}
