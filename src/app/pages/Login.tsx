import { useState, type FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { HardHat } from "lucide-react";
import { t } from "@/i18n";
import { supabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/app/auth";
import { Field } from "@/components/ui";

export function Login() {
  const { ready, userId, signInWithPassword, signInWithMagicLink } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/app";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (ready && userId) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const err = await signInWithPassword(email.trim(), password);
    setBusy(false);
    if (err) setError(/invalid/i.test(err) ? t("auth.invalid") : err);
  };

  const magic = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    const err = await signInWithMagicLink(email.trim());
    setBusy(false);
    if (err) setError(err);
    else setInfo(t("auth.magicLinkSent"));
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-fg">
            <HardHat className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-semibold">{t("app.name")}</h1>
          <p className="mt-1 text-sm text-muted">{t("app.tagline")}</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <h2 className="text-base font-semibold">{t("auth.title")}</h2>
            <p className="text-sm text-muted">{t("auth.subtitle")}</p>
          </div>
          {!supabaseConfigured && <p className="rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn">{t("auth.notConfigured")}</p>}
          <Field label={t("auth.email")}>
            <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={t("auth.password")}>
            <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
          {info && <p className="rounded-xl bg-ok/15 px-3 py-2 text-sm text-ok">{info}</p>}
          <button type="submit" className="btn-accent w-full" disabled={busy}>
            {busy ? t("auth.signingIn") : t("auth.signIn")}
          </button>
          <button type="button" className="w-full text-center text-xs text-muted underline-offset-2 hover:underline" onClick={() => void magic()} disabled={busy}>
            {t("auth.magicLink")}
          </button>
        </form>
      </div>
    </div>
  );
}
