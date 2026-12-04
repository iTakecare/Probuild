// =============================================================================
//  buildflow-voice — assistant vocal : un message dicté devient un texte clair, l'original est gardé.
//
//  Routes (derrière Kong : /voice/v1/…) :
//    POST /dicter   { path, context, tender_id?, mime_type?, file_size?, duration_seconds?, hint? }  nouveau message
//                   { id }                                                                          reprise d'un message
//    GET  /sante    contrôle de vie
//
//  Chaîne : le navigateur dépose l'enregistrement dans le bucket « chantiers » (dossier voix), puis appelle /dicter.
//  Le service relit le fichier, le fait transcrire par le Whisper auto-hébergé (l'audio ne quitte pas le serveur),
//  puis demande à la passerelle IA du studio de mettre la transcription au propre. Sans jeton de passerelle, ou
//  plafond atteint, le texte rendu est la transcription brute.
//
//  Droits : chaque requête porte le jeton de l'utilisateur, transmis tel quel au stockage et à PostgREST. La RLS
//  décide donc seule de ce qu'il peut lire et écrire ; le service n'a aucune clé de service.
//  Aucune dépendance : Node 24 seul.
// =============================================================================
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8787);
const REST_URL = (process.env.REST_URL ?? "http://buildflow-rest:3000").replace(/\/$/, "");
const STORAGE_URL = (process.env.STORAGE_URL ?? "http://buildflow-storage:5000").replace(/\/$/, "");
const WHISPER_URL = (process.env.WHISPER_URL ?? "http://onjob-whisper:9000").replace(/\/$/, "");
const AI_GATEWAY_URL = process.env.AI_GATEWAY_URL ?? "http://vibecode-app:3200/api/ai/complete";
const AI_GATEWAY_TOKEN = process.env.AI_GATEWAY_TOKEN ?? "";
// Modèle connu de la passerelle (un modèle inconnu y bascule sur son modèle par défaut).
const AI_MODEL = process.env.AI_MODEL ?? "claude-opus-5";
const BUCKET = "chantiers";

const MAX_AUDIO = 30 * 1024 * 1024;
const MAX_TRANSCRIPT = 20000;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_RE = new RegExp(`^${UUID}$`, "i");
const PATH_RE = new RegExp(`^(${UUID})/(${UUID})/voix/[A-Za-z0-9._-]{1,200}$`, "i");
const NOTE_FIELDS = "id,org_id,project_id,context,tender_id,file_path,mime_type,file_size,duration_seconds,transcript,text,status,error,created_by,created_at";

/** Ce que l'assistant rédige, selon l'usage du message. */
const CONTEXTS = {
  tender_presentation: {
    purpose: "presentation-appel-offres",
    system:
      "Tu mets au propre la présentation orale de travaux qu'un entrepreneur général belge du bâtiment dicte pour un appel " +
      "d'offres : elle sera lue par les sous-traitants consultés avant de remettre prix. Le message a été transcrit " +
      "automatiquement.\n\n" +
      "Rends un texte clair et direct, en français, à la première personne du pluriel ou à la forme impersonnelle : " +
      "phrases complètes, sans hésitations, répétitions ni tics de langage. Garde tous les faits dits : lieux, pièces, " +
      "quantités, dimensions, matériaux, délais, contraintes d'accès ou d'horaire, ce qui est compris ou non. Des " +
      "paragraphes courts ; une liste à tirets seulement si le message énumère plusieurs travaux.\n\n" +
      "N'invente rien et n'ajoute aucun prix, aucune quantité, aucune norme qui n'a pas été dite. Corrige ce que la " +
      "transcription a manifestement déformé (termes de métier, noms cités dans le contexte du chantier). Pas de titre, " +
      "pas de formule d'appel ni de politesse, pas de signature, pas de mise en forme autre que les tirets.\n\n" +
      "Réponds uniquement par le texte mis au propre.",
  },
};

// ---------------------------------------------------------------------------
// Outils HTTP
// ---------------------------------------------------------------------------
function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 20000) throw new HttpError(413, "Requête trop longue.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "Requête illisible.");
  }
}

function userToken(req) {
  const t = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!t) throw new HttpError(401, "Connexion requise.");
  return t;
}

/** Appel PostgREST avec le jeton de l'utilisateur : la RLS décide. */
async function rest(pathAndQuery, token, { method = "GET", body, prefer } = {}) {
  const r = await fetch(`${REST_URL}${pathAndQuery}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(prefer ? { prefer } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) throw new HttpError(401, "Session expirée : reconnectez-vous.");
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new HttpError(r.status >= 500 ? 502 : r.status === 403 ? 403 : 400, `Base de données : ${detail.slice(0, 200) || r.status}`);
  }
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

// ---------------------------------------------------------------------------
// Chaîne : fichier → transcription → texte au propre
// ---------------------------------------------------------------------------
async function fetchAudio(path, token) {
  const r = await fetch(`${STORAGE_URL}/object/authenticated/${BUCKET}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new HttpError(r.status === 401 ? 401 : 404, "Enregistrement introuvable.");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length === 0) throw new HttpError(400, "L'enregistrement est vide.");
  if (buf.length > MAX_AUDIO) throw new HttpError(413, "L'enregistrement est trop long.");
  return { buf, type: r.headers.get("content-type") ?? "application/octet-stream" };
}

/** Transcription par le Whisper auto-hébergé : rien ne sort de l'infrastructure. */
async function transcribe(audio, name) {
  const form = new FormData();
  form.append("audio_file", new Blob([audio.buf], { type: audio.type }), name);
  let r;
  try {
    r = await fetch(`${WHISPER_URL}/asr?task=transcribe&language=fr&output=txt&encode=true`, { method: "POST", body: form, signal: AbortSignal.timeout(280000) });
  } catch {
    throw new Error("Le service de transcription ne répond pas.");
  }
  if (!r.ok) throw new Error(`Transcription indisponible (HTTP ${r.status}).`);
  return (await r.text()).replace(/\s+/g, " ").trim().slice(0, MAX_TRANSCRIPT);
}

/** Mise au propre par la passerelle IA. Rend null quand il faut se contenter de la transcription. */
async function rewrite(transcript, context, about) {
  const spec = CONTEXTS[context];
  if (!AI_GATEWAY_TOKEN || !spec) return null;
  try {
    const r = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${AI_GATEWAY_TOKEN}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        // Sert au studio à ventiler la dépense par usage, pas seulement par application.
        purpose: spec.purpose,
        model: AI_MODEL,
        max_tokens: 3000,
        system: spec.system,
        messages: [{ role: "user", content: `Contexte du chantier :\n${JSON.stringify(about, null, 2)}\n\nTranscription brute du message :\n${transcript}` }],
      }),
    });
    if (!r.ok) {
      const detail = await r.json().catch(() => ({}));
      console.error(`passerelle IA : HTTP ${r.status} ${detail?.capped ? "(plafond mensuel atteint)" : String(detail?.error?.message ?? detail?.error ?? "").slice(0, 200)}`);
      return null;
    }
    const data = await r.json();
    const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    return text || null;
  } catch (e) {
    console.error(`passerelle IA : ${e?.message ?? e}`);
    return null;
  }
}

const clip = (v, n) => String(v ?? "").trim().slice(0, n);

async function dictate(req, res) {
  const token = userToken(req);
  const body = await readJson(req);
  let note;

  if (body.id !== undefined) {
    // Reprise d'un message dont la transcription a échoué.
    if (!UUID_RE.test(String(body.id))) throw new HttpError(400, "Identifiant de message invalide.");
    const rows = await rest(`/voice_notes?id=eq.${body.id}&select=${NOTE_FIELDS}`, token);
    if (!rows?.length) throw new HttpError(404, "Message introuvable.");
    note = rows[0];
  } else {
    const path = String(body.path ?? "");
    const m = PATH_RE.exec(path);
    if (!m) throw new HttpError(400, "Chemin d'enregistrement invalide.");
    const context = CONTEXTS[body.context] ? body.context : "tender_presentation";
    const tender = UUID_RE.test(String(body.tender_id ?? "")) ? body.tender_id : null;
    const duration = Number(body.duration_seconds);
    const rows = await rest(`/voice_notes?select=${NOTE_FIELDS}`, token, {
      method: "POST",
      prefer: "return=representation",
      body: {
        org_id: m[1],
        project_id: m[2],
        context,
        tender_id: tender,
        file_path: path,
        mime_type: clip(body.mime_type, 80),
        file_size: Math.max(0, Math.round(Number(body.file_size) || 0)),
        duration_seconds: Number.isFinite(duration) && duration > 0 ? Math.round(duration * 10) / 10 : null,
      },
    });
    note = rows[0];
  }

  const patch = async (values) => {
    const rows = await rest(`/voice_notes?id=eq.${note.id}&select=${NOTE_FIELDS}`, token, { method: "PATCH", prefer: "return=representation", body: values });
    return rows?.[0] ?? { ...note, ...values };
  };

  let transcript;
  try {
    const audio = await fetchAudio(note.file_path, token);
    transcript = await transcribe(audio, note.file_path.split("/").pop());
  } catch (e) {
    // L'original reste gardé : le message pourra être repris.
    return send(res, 200, await patch({ status: "failed", error: clip(e?.message ?? e, 300) }));
  }
  if (!transcript) return send(res, 200, await patch({ status: "empty", transcript: "", text: "", error: "" }));

  const projects = await rest(`/projects?id=eq.${note.project_id}&select=name,city,address`, token).catch(() => []);
  const hint = body.hint && typeof body.hint === "object" ? body.hint : {};
  const about = {
    chantier: projects?.[0]?.name ?? "",
    adresse: [projects?.[0]?.address, projects?.[0]?.city].filter(Boolean).join(", "),
    lot: clip(hint.lot, 120),
    titre: clip(hint.title, 160),
    postes: Array.isArray(hint.items) ? hint.items.slice(0, 40).map((x) => clip(x, 160)) : [],
  };
  const clean = await rewrite(transcript, note.context, about);
  send(res, 200, await patch({ status: clean ? "done" : "raw", transcript, text: clean ?? transcript, error: "" }));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    const route = url.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && route === "/sante") return send(res, 200, { ok: true, redaction: !!AI_GATEWAY_TOKEN });
    if (req.method === "POST" && route === "/dicter") return await dictate(req, res);
    send(res, 404, { error: "Route inconnue." });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: e instanceof HttpError ? e.message : "Erreur du service vocal." });
  }
}).listen(PORT, () => console.log(`buildflow-voice à l'écoute sur ${PORT} (rédaction ${AI_GATEWAY_TOKEN ? "active" : "inactive"})`));
