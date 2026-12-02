/**
 * Page de pointage ouverte par le QR code du chantier (§ 5.5) : /pointage/<jeton>.
 * Un geste pour l'arrivée, un geste pour le départ. Avec un compte reconnu sur le chantier, rien à saisir ;
 * sans compte, la personne donne son nom (retenu sur l'appareil). Sans réseau, le pointage est gardé sur l'appareil
 * avec son heure et part au retour du réseau.
 */
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, LogIn, LogOut, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/app/auth";
import { t } from "@/i18n";
import { ErrorNote, Field, Spinner } from "@/components/ui";
import { isNetworkError, isOnline, reportNetworkFailure, useOnline } from "@/lib/offline/net";
import { enqueue, useOutbox } from "@/lib/offline/outbox";
import { PUNCH_KIND } from "./offline";
import { deviceId, fetchPunchInfo, newId, position, PunchRefused, readLocalPunch, rememberedWho, rememberWho, sendPunch, writeLocalPunch, type PunchInfo, type PunchPayload } from "./punch";

const OPEN_FOR = 16 * 3600 * 1000;
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

interface Done {
  /** Identifiant du geste : dit si le pointage attend encore sur l'appareil */
  id: string;
  action: "in" | "out";
  at: string;
  queued: boolean;
  already: boolean;
}

export function PunchScreen({ token }: { token: string }) {
  const { userId, email, ready } = useAuth();
  const online = useOnline();
  const location = useLocation();
  const qc = useQueryClient();
  const outbox = useOutbox();
  const [local, setLocal] = useState(() => readLocalPunch(token));
  const [who, setWho] = useState(rememberedWho);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);

  const infoQ = useQuery({
    queryKey: ["token_attendance", token, userId],
    enabled: ready && !!token,
    staleTime: 0,
    retry: (failures, e) => {
      if (e instanceof PunchRefused) return false;
      if (isNetworkError(e)) reportNetworkFailure();
      return failures < 2;
    },
    queryFn: async () => fetchPunchInfo(token, (await supabase.auth.getSession()).data.session?.access_token ?? null),
  });
  const info: PunchInfo | undefined = infoQ.data;

  // Ce que l'appareil sait de ce lien n'appartient qu'au compte qui l'a consulté.
  const known = local && local.userId === userId ? local : null;
  const waiting = outbox.filter((i) => i.kind === PUNCH_KIND && i.state === "pending" && (i.payload as PunchPayload).token === token);

  useEffect(() => {
    if (!info) return;
    // Tant qu'un pointage attend sur l'appareil, c'est lui qui dit si la personne est sur place.
    const next = { userId, info: { project: info.project, organization: info.organization, me: info.me }, open: waiting.length ? (known?.open ?? null) : info.open ? { at: info.open.check_in } : null };
    setLocal(next);
    writeLocalPunch(token, next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);

  const view = info ?? known?.info ?? null;
  const me = view?.me ?? null;
  // Une arrivée de la veille n'est plus « en cours » : le serveur applique la même règle (16 heures).
  const open = known?.open && Date.now() - new Date(known.open.at).getTime() < OPEN_FOR ? known.open : null;
  const guest = !me;
  const name = who.name.trim();
  // Connectée mais chantier pas encore confirmé (premier scan sans réseau) : le serveur la reconnaîtra à l'envoi,
  // le nom n'est demandé qu'à titre de secours.
  const nameRequired = guest && !(userId && !view);
  const invalid = infoQ.error instanceof PunchRefused;
  const projectName = view?.project.name ?? t("suivi.punch.unknownProject");

  // Le dernier geste attend-il encore sur l'appareil ? (faux dès qu'il est parti)
  const doneItem = done?.queued ? outbox.find((i) => i.id === done.id) : undefined;
  const doneWaiting = doneItem?.state === "pending";

  const label = (action: "in" | "out", at: string) => t(action === "in" ? "suivi.punch.queuedIn" : "suivi.punch.queuedOut", { project: projectName, time: hhmm(at) });

  const punch = async (action: "in" | "out") => {
    setBusy(true);
    setError(null);
    setDone(null);
    const clientId = newId();
    const at = new Date().toISOString();
    try {
      const where = await position();
      if (guest) rememberWho({ name, company: who.company.trim() });
      const payload: PunchPayload = { token, action, at, device: deviceId(), name: me?.name ?? (name || (nameRequired ? "" : (email ?? ""))), company: me?.company ?? who.company.trim(), latitude: where?.latitude ?? null, longitude: where?.longitude ?? null };
      // Reconnue sur le chantier (ou chantier pas encore confirmé, faute de réseau) : le pointage part sous son compte.
      const asUser = me || !view ? userId : null;
      const remember = (openAt: string | null) => {
        const next = { userId, info: known?.info ?? (info ? { project: info.project, organization: info.organization, me: info.me } : null), open: openAt ? { at: openAt } : null };
        setLocal(next);
        writeLocalPunch(token, next);
      };
      let sent = false;
      if (isOnline()) {
        try {
          const accessToken = asUser ? ((await supabase.auth.getSession()).data.session?.access_token ?? null) : null;
          if (asUser && !accessToken) throw new Error("session en attente");
          const result = await sendPunch(payload, clientId, accessToken);
          sent = true;
          remember(result.check_out ? null : result.check_in);
          setDone({ id: clientId, action, at: action === "in" ? result.check_in : (result.check_out ?? at), queued: false, already: result.already });
          void qc.invalidateQueries({ queryKey: ["token_attendance", token] });
        } catch (e) {
          if (e instanceof PunchRefused) {
            setError(e.message);
            void qc.invalidateQueries({ queryKey: ["token_attendance", token] });
            return;
          }
          if (isNetworkError(e)) reportNetworkFailure();
        }
      }
      if (!sent) {
        await enqueue<PunchPayload>({ id: clientId, kind: PUNCH_KIND, userId: asUser, label: label(action, at), payload, createdAt: at });
        remember(action === "in" ? at : null);
        setDone({ id: clientId, action, at, queued: true, already: false });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!ready || (infoQ.isLoading && !known)) return <Spinner />;
  if (invalid) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-semibold">{t("suivi.punch.title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("suivi.punch.invalid")}</p>
      </div>
    );
  }

  return (
    <div className="card p-6">
      <div className="eyebrow">{t("suivi.punch.title")}</div>
      <h1 className="mt-1 text-xl font-semibold">{projectName}</h1>
      {view && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          {[view.project.address, view.project.city].filter(Boolean).join(", ") || "—"}
        </p>
      )}
      {!view && <p className="mt-2 text-sm text-muted">{t("suivi.punch.unknownHint")}</p>}
      {!view && userId && <p className="mt-2 text-sm text-muted">{t("suivi.punch.unknownSignedIn")}</p>}

      {info?.closed ? (
        <p className="mt-5 rounded-xl bg-surface-2 px-3 py-2 text-sm">{t("suivi.punch.closed")}</p>
      ) : (
        <>
          <div className="mt-5">
            {me ? (
              <p className="text-sm">
                {t("suivi.punch.hello", { name: me.name })}
                {me.company && <span className="text-muted"> · {me.company}</span>}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("suivi.punch.name")}>
                  <input className="input" autoComplete="name" value={who.name} maxLength={80} onChange={(e) => setWho({ ...who, name: e.target.value })} />
                </Field>
                <Field label={t("suivi.punch.company")}>
                  <input className="input" autoComplete="organization" value={who.company} maxLength={80} onChange={(e) => setWho({ ...who, company: e.target.value })} />
                </Field>
                {view && (
                  <p className="text-xs text-muted sm:col-span-2">
                    {userId ? t("suivi.punch.accountNotOnProject") : t("suivi.punch.guestHint")}{" "}
                    {!userId && (
                      <Link to="/login" state={{ from: location.pathname }} className="font-medium text-fg underline underline-offset-2">
                        {t("suivi.punch.signIn")}
                      </Link>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>

          {open && (
            <p className="mt-4 flex items-center gap-1.5 text-sm">
              <Clock className="h-4 w-4 shrink-0 text-ok" />
              {t("suivi.punch.onSiteSince", { time: hhmm(open.at) })}
            </p>
          )}

          <button type="button" className="btn-primary mt-4 h-14 w-full text-base" disabled={busy || (nameRequired && !name)} onClick={() => void punch(open ? "out" : "in")}>
            {open ? <LogOut className="h-5 w-5" /> : <LogIn className="h-5 w-5" />}
            {busy ? t("suivi.punch.sending") : open ? t("suivi.punch.out") : t("suivi.punch.in")}
          </button>
        </>
      )}

      {done && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-ok/30 bg-ok/10 px-3 py-2.5 text-sm" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
          <div>
            <div className="font-medium">
              {done.already ? t("suivi.punch.alreadyIn", { time: hhmm(done.at) }) : t(done.action === "in" ? "suivi.punch.doneIn" : "suivi.punch.doneOut", { time: hhmm(done.at) })}
            </div>
            {doneWaiting && <div className="mt-0.5 text-xs text-muted">{t("suivi.punch.queuedHint")}</div>}
            {done.queued && !doneItem && <div className="mt-0.5 text-xs text-muted">{t("suivi.punch.queuedSent")}</div>}
            {doneItem?.state === "failed" && <div className="mt-0.5 text-xs text-bad">{t("suivi.offline.refusedBecause", { reason: doneItem.error ?? "—" })}</div>}
          </div>
        </div>
      )}
      {error && (
        <div className="mt-4">
          <ErrorNote error={error} />
        </div>
      )}
      {!online && !done && <p className="mt-4 text-xs text-muted">{t("suivi.punch.offlineHint")}</p>}
      {waiting.length > 0 && !doneWaiting && <p className="mt-3 text-xs text-muted">{t("suivi.punch.waiting", { n: waiting.length })}</p>}
      <p className="mt-5 text-xs text-faint">{t("suivi.punch.positionHint")}</p>
    </div>
  );
}

/** Route publique /pointage/:token (le QR code du chantier pointe ici). */
export function PunchPage() {
  const { token = "" } = useParams();
  return (
    <div className="min-h-screen bg-bg px-4 py-8">
      <div className="mx-auto max-w-md">
        <div className="mb-5 text-sm font-semibold">{t("app.name")}</div>
        <PunchScreen token={token} />
      </div>
    </div>
  );
}

/** Même écran derrière un lien /p/<jeton> (inscrit dans ACTIONS de la page des liens personnels). */
export function AttendanceAction({ token }: { token: string }) {
  return <PunchScreen token={token} />;
}
