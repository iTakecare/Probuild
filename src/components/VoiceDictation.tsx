/**
 * Assistant vocal, côté écran (voir src/lib/voice.ts) :
 *  - VoiceDictation : « Dicter » (micro) ou « Importer un enregistrement », puis le texte mis au propre est rendu à l'appelant ;
 *  - VoiceNoteList  : les messages d'origine, à réécouter, avec leur transcription brute.
 */
import { useEffect, useRef, useState } from "react";
import { FileAudio, Loader2, Mic, Play, RotateCcw, Square } from "lucide-react";
import { t } from "@/i18n";
import { errorMessage, fileUrl } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { canRecord, dictate, recordingMime, retryVoiceNote, type VoiceContext, type VoiceHint, type VoiceNote } from "@/lib/voice";
import { Badge } from "./ui";

/** Durée maximale d'un message dicté. */
const MAX_SECONDS = 180;
const MAX_IMPORT = 25 * 1024 * 1024;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

interface Props {
  orgId: string;
  projectId: string;
  context: VoiceContext;
  tenderId?: string | null;
  hint?: VoiceHint;
  /** Le message est transcrit : son texte (mis au propre, ou brut à défaut) est prêt. */
  onNote: (note: VoiceNote) => void;
}

export function VoiceDictation({ orgId, projectId, context, tenderId, hint, onNote }: Props) {
  const [phase, setPhase] = useState<"idle" | "recording" | "working">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const timer = useRef<number | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);
  const latest = useRef({ hint, onNote });
  latest.current = { hint, onNote };

  const stopTimer = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  const release = () => {
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
  };
  // Fenêtre fermée en cours d'enregistrement : le micro est rendu.
  useEffect(
    () => () => {
      stopTimer();
      if (recorder.current && recorder.current.state !== "inactive") {
        recorder.current.onstop = null;
        recorder.current.stop();
      }
      release();
    },
    [],
  );

  const process = async (audio: Blob, durationSeconds: number | null, fileName?: string) => {
    setPhase("working");
    setError("");
    setNotice("");
    try {
      const note = await dictate({ orgId, projectId, context, tenderId, audio, fileName, durationSeconds, hint: latest.current.hint });
      latest.current.onNote(note);
      if (note.status === "raw") setNotice(t("common.voice.rawNotice"));
      else if (note.status === "empty") setError(t("common.voice.empty"));
      else if (note.status === "failed") setError(t("common.voice.failed", { error: note.error }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPhase("idle");
    }
  };

  const start = async () => {
    setError("");
    setNotice("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = recordingMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stopTimer();
        const duration = (Date.now() - started.current) / 1000;
        const audio = new Blob(chunks.current, { type: rec.mimeType || mime || "audio/webm" });
        release();
        if (audio.size === 0 || duration < 1) {
          setPhase("idle");
          setError(t("common.voice.tooShort"));
          return;
        }
        void process(audio, duration);
      };
      recorder.current = rec;
      started.current = Date.now();
      setSeconds(0);
      rec.start(1000);
      setPhase("recording");
      timer.current = window.setInterval(() => {
        const elapsed = (Date.now() - started.current) / 1000;
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS && rec.state !== "inactive") rec.stop();
      }, 500);
    } catch {
      release();
      setPhase("idle");
      setError(t("common.voice.micRefused"));
    }
  };

  const stop = () => {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT) {
      setError(t("common.voice.tooBig"));
      return;
    }
    void process(file, null, file.name);
  };

  return (
    <div className="rounded-xl border border-line bg-surface-2/50 px-3 py-2.5" data-nodraft>
      <div className="flex flex-wrap items-center gap-2">
        {phase === "recording" ? (
          <>
            <button type="button" className="btn-accent h-9" onClick={stop}>
              <Square className="h-3.5 w-3.5" />
              {t("common.voice.stop")}
            </button>
            <span className="flex items-center gap-2 text-sm">
              <span className="h-2 w-2 animate-pulse rounded-full bg-bad" />
              <span className="num">{clock(seconds)}</span>
              <span className="text-xs text-muted">{t("common.voice.recording", { max: clock(MAX_SECONDS) })}</span>
            </span>
          </>
        ) : phase === "working" ? (
          <span className="flex items-center gap-2 py-1.5 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("common.voice.working")}
          </span>
        ) : (
          <>
            {canRecord() && (
              <button type="button" className="btn-outline h-9" onClick={() => void start()}>
                <Mic className="h-4 w-4" />
                {t("common.voice.dictate")}
              </button>
            )}
            <button type="button" className="btn-ghost h-9 text-sm" onClick={() => picker.current?.click()}>
              <FileAudio className="h-4 w-4" />
              {t("common.voice.import")}
            </button>
            <input
              ref={picker}
              type="file"
              accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav,.webm,.aac"
              className="hidden"
              aria-label={t("common.voice.import")}
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <span className="text-xs text-faint">{t("common.voice.hint")}</span>
          </>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-bad">{error}</p>}
      {notice && <p className="mt-2 text-xs text-muted">{notice}</p>}
    </div>
  );
}

/** Messages d'origine : réécoute, transcription brute, reprise du texte. */
export function VoiceNoteList({ notes, hint, onUse, onChange }: { notes: VoiceNote[]; hint?: VoiceHint; /** Remet le texte du message dans le champ. */ onUse?: (note: VoiceNote) => void; /** Un message repris a changé. */ onChange?: (note: VoiceNote) => void }) {
  if (notes.length === 0) return null;
  return (
    <div className="mt-2" data-nodraft>
      <div className="eyebrow mb-1">{t("common.voice.originals", { n: notes.length })}</div>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {notes.map((note) => (
          <VoiceNoteRow key={note.id} note={note} hint={hint} onUse={onUse} onChange={onChange} />
        ))}
      </ul>
    </div>
  );
}

function VoiceNoteRow({ note, hint, onUse, onChange }: { note: VoiceNote; hint?: VoiceHint; onUse?: (note: VoiceNote) => void; onChange?: (note: VoiceNote) => void }) {
  const [src, setSrc] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const listen = async () => {
    setError("");
    try {
      setSrc(await fileUrl(note.file_path));
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const retry = async () => {
    setBusy(true);
    setError("");
    try {
      onChange?.(await retryVoiceNote(note.id, hint));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const usable = note.status === "done" || note.status === "raw";
  return (
    <li className="px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="font-medium">{fmtDateTime(note.created_at)}</span>
        {note.duration_seconds ? <span className="num text-xs text-muted">{clock(Number(note.duration_seconds))}</span> : null}
        {note.status === "raw" && <Badge tone="neutral">{t("common.voice.statusRaw")}</Badge>}
        {note.status === "empty" && <Badge tone="neutral">{t("common.voice.statusEmpty")}</Badge>}
        {note.status === "failed" && <Badge tone="bad">{t("common.voice.statusFailed")}</Badge>}
        <span className="ml-auto flex flex-wrap items-center gap-1">
          {!src && (
            <button type="button" className="btn-ghost h-8 px-2 text-xs" onClick={() => void listen()}>
              <Play className="h-3.5 w-3.5" />
              {t("common.voice.listen")}
            </button>
          )}
          {note.transcript && (
            <button type="button" className="btn-ghost h-8 px-2 text-xs" onClick={() => setOpen(!open)}>
              {t(open ? "common.voice.hideTranscript" : "common.voice.showTranscript")}
            </button>
          )}
          {usable && onUse && (
            <button type="button" className="btn-ghost h-8 px-2 text-xs" onClick={() => onUse(note)}>
              {t("common.voice.use")}
            </button>
          )}
          {note.status === "failed" && (
            <button type="button" className="btn-ghost h-8 px-2 text-xs" disabled={busy} onClick={() => void retry()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              {t("common.voice.retry")}
            </button>
          )}
        </span>
      </div>
      {src && <audio className="mt-2 h-9 w-full" controls autoPlay src={src} />}
      {open && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">{note.transcript}</p>}
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </li>
  );
}
