// =============================================================================
//  buildflow-voice — assistant vocal : un message dicté devient un texte clair, l'original est gardé ; des notes de
//  visite deviennent le brouillon d'un devis.
//
//  Routes (derrière Kong : /voice/v1/…) :
//    POST /dicter   { path, context, tender_id?, mime_type?, file_size?, duration_seconds?, hint? }  nouveau message
//                   { id }                                                                          reprise d'un message
//    POST /devis    { project_id, notes }                          notes de visite → postes proposés (rien n'est écrit)
//                   { project_id, notes?, draft, instruction }     brouillon + consigne → ce qui change
//    GET  /sante    contrôle de vie
//
//  Chaîne : le navigateur dépose l'enregistrement dans le bucket « chantiers » (dossier voix), puis appelle /dicter.
//  Le service relit le fichier, le fait transcrire par le Whisper auto-hébergé (l'audio ne quitte pas le serveur),
//  puis demande à la passerelle IA du studio de mettre la transcription au propre. Sans jeton de passerelle, ou
//  plafond atteint, le texte rendu est la transcription brute.
//
//  /devis ne lit que le chantier et la bibliothèque de prix (libellés, unités, catégories : pas les prix) et n'écrit
//  rien : il rend une proposition, que l'utilisateur contrôle dans l'aperçu d'import avant de créer les postes. Les
//  règles de cette proposition (bibliothèque, estimation, quantité non dite, suggestion) sont dans devis.mjs.
//
//  Droits : chaque requête porte le jeton de l'utilisateur, transmis tel quel au stockage et à PostgREST. La RLS
//  décide donc seule de ce qu'il peut lire et écrire ; le service n'a aucune clé de service.
//  Aucune dépendance : Node 24 seul.
// =============================================================================
import { createServer } from "node:http";
import { DRAFT_SCHEMA, DRAFT_SYSTEM, MAX_INSTRUCTION, MAX_NOTES, REVISE_SCHEMA, REVISE_SYSTEM, cleanChanges, cleanDraft, cleanLines, draftMessage, numbersIn, parseJson, reviseMessage, shortlist } from "./devis.mjs";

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
  // Notes de visite dictées pour un devis (ou consigne de correction d'un brouillon) : le texte rendu est relu par
  // l'utilisateur, puis envoyé à /devis.
  quote_notes: {
    purpose: "notes-visite-devis",
    system:
      "Tu mets au propre ce qu'un entrepreneur général belge du bâtiment dicte pour préparer un devis : ses notes de " +
      "visite d'un chantier, ou une consigne de correction d'un devis en cours. Le message a été transcrit " +
      "automatiquement.\n\n" +
      "Notes de visite : rends une liste à tirets, un ouvrage par ligne, dans l'ordre du message, en regroupant par " +
      "pièce ou par corps de métier quand le message le fait. Garde tels quels tous les faits dits : pièces, " +
      "quantités, dimensions, matériaux, marques, prix, ce qui est compris ou non. Consigne de correction (« passe " +
      "la faïence à un mètre vingt », « ajoute la peinture du plafond ») : rends-la simplement en phrases claires.\n\n" +
      "N'invente rien, ne calcule rien, n'ajoute aucun travail, aucune quantité ni aucun prix qui n'a pas été dit. " +
      "Corrige ce que la transcription a manifestement déformé (termes de métier). Pas de titre, pas de formule de " +
      "politesse, pas de mise en forme autre que les tirets.\n\n" +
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
  constructor(status, message, code) {
    super(message);
    this.status = status;
    // Motif lisible par l'écran : « unconfigured », « capped ».
    this.code = code;
  }
}

async function readJson(req, max = 20000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, "Requête trop longue.");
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

// ---------------------------------------------------------------------------
// Brouillon de devis : notes de visite → postes proposés
// ---------------------------------------------------------------------------
/** Réponse du modèle selon un schéma ; redemandée en JSON libre si ce modèle refuse la sortie structurée. */
async function askJson({ purpose, system, schema, content }, structured = true) {
  let r;
  try {
    r = await fetch(AI_GATEWAY_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${AI_GATEWAY_TOKEN}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(170000),
      body: JSON.stringify({
        purpose,
        model: AI_MODEL,
        max_tokens: 8000,
        system: system + (structured ? "" : `\n\nRéponds uniquement par un objet JSON conforme à ce schéma :\n${JSON.stringify(schema)}`),
        messages: [{ role: "user", content }],
        ...(structured ? { output_config: { format: { type: "json_schema", schema } } } : {}),
      }),
    });
  } catch {
    throw new HttpError(502, "L'assistant de rédaction ne répond pas. Réessayez dans un instant.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (data?.capped) throw new HttpError(429, "Le plafond mensuel de l'assistant de rédaction est atteint : le devis se saisit ou s'importe comme d'habitude.", "capped");
    const msg = String(data?.error?.message ?? data?.error ?? `HTTP ${r.status}`);
    if (structured && r.status === 400 && /output_config|json_schema|format/i.test(msg)) return askJson({ purpose, system, schema, content }, false);
    console.error(`passerelle IA (devis) : HTTP ${r.status} ${msg.slice(0, 200)}`);
    throw new HttpError(502, "L'assistant de rédaction est indisponible pour l'instant.");
  }
  const text = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
  const parsed = parseJson(text);
  if (!parsed || typeof parsed !== "object") {
    // Réponse coupée (trop de postes) ou illisible : rien n'est rendu plutôt qu'un brouillon tronqué.
    console.error(`passerelle IA (devis) : réponse illisible (${data.stop_reason ?? "?"})`);
    throw new HttpError(502, data.stop_reason === "max_tokens" ? "Ces notes donnent trop de postes pour un seul passage : envoyez-les en deux fois." : "L'assistant a rendu une réponse illisible. Réessayez.");
  }
  return parsed;
}

async function draftQuote(req, res) {
  const token = userToken(req);
  const body = await readJson(req, 400000);
  const projectId = String(body.project_id ?? "");
  if (!UUID_RE.test(projectId)) throw new HttpError(400, "Chantier invalide.");
  const notes = String(body.notes ?? "").replace(/\r/g, "").trim().slice(0, MAX_NOTES);
  const instruction = String(body.instruction ?? "").replace(/\r/g, "").trim().slice(0, MAX_INSTRUCTION);
  const revising = body.draft !== undefined;
  const draft = revising ? cleanDraft(body.draft) : [];
  if (revising ? !instruction || !draft.length : notes.length < 10) throw new HttpError(400, revising ? "Indiquez ce qu'il faut corriger." : "Décrivez les travaux en quelques mots au moins.");

  // Le chantier, lu avec le jeton de l'utilisateur : la RLS dit s'il y a accès.
  const projects = await rest(`/projects?id=eq.${projectId}&select=id,org_id,name,city,address`, token);
  const project = projects?.[0];
  if (!project) throw new HttpError(404, "Chantier introuvable.");
  // Même droit que l'import d'un métré. Si la fonction n'est pas joignable, la RLS tranchera à la création des postes.
  const allowed = await rest("/rpc/can_edit_costs", token, { method: "POST", body: { p_org: project.org_id } }).catch(() => null);
  if (allowed === false) throw new HttpError(403, "La rédaction d'un devis est réservée aux personnes qui gèrent les prix du chantier.");
  if (!AI_GATEWAY_TOKEN) throw new HttpError(503, "L'assistant de rédaction n'est pas configuré sur ce serveur : le devis se saisit ou s'importe comme d'habitude.", "unconfigured");

  const library = (await rest(`/library_items?org_id=eq.${project.org_id}&active=eq.true&select=id,label,unit,category&order=category.asc,label.asc&limit=3000`, token).catch(() => [])) ?? [];
  const list = shortlist(revising ? `${instruction}\n${notes}` : notes, library);
  const about = { chantier: project.name ?? "", adresse: [project.address, project.city].filter(Boolean).join(", ") };
  const known = numbersIn(`${notes}\n${instruction}`);

  if (!revising) {
    const answer = await askJson({ purpose: "devis-notes-visite", system: DRAFT_SYSTEM, schema: DRAFT_SCHEMA, content: draftMessage({ about, list, notes }) });
    const lines = cleanLines(answer.postes, list, known);
    if (!lines.length) throw new HttpError(422, "Aucun poste n'a pu être tiré de ces notes : décrivez les travaux à réaliser.");
    return send(res, 200, { lines, changes: [], remarks: String(answer.remarques ?? "").trim().slice(0, 600), library: { sent: list.length, total: library.length } });
  }
  const answer = await askJson({ purpose: "devis-correction", system: REVISE_SYSTEM, schema: REVISE_SCHEMA, content: reviseMessage({ about, list, notes, draft, instruction }) });
  send(res, 200, {
    lines: cleanLines(answer.ajouts, list, known, { allowSuggestions: false }),
    changes: cleanChanges(answer.modifications, draft.length, known),
    remarks: String(answer.remarques ?? "").trim().slice(0, 600),
    library: { sent: list.length, total: library.length },
  });
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    const route = url.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && route === "/sante") return send(res, 200, { ok: true, redaction: !!AI_GATEWAY_TOKEN, devis: !!AI_GATEWAY_TOKEN });
    if (req.method === "POST" && route === "/dicter") return await dictate(req, res);
    if (req.method === "POST" && route === "/devis") return await draftQuote(req, res);
    send(res, 404, { error: "Route inconnue." });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status >= 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: e instanceof HttpError ? e.message : "Erreur du service vocal.", ...(e instanceof HttpError && e.code ? { code: e.code } : {}) });
  }
}).listen(PORT, () => console.log(`buildflow-voice à l'écoute sur ${PORT} (rédaction ${AI_GATEWAY_TOKEN ? "active" : "inactive"})`));
