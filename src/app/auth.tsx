/** Authentification Supabase : session courante et actions de connexion. */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { clearAllDrafts, setDraftOwner } from "@/lib/formDraft";
import { rememberedIdentity, type Identity } from "@/lib/offline/identity";
import { isOnline, setAuthSuspended, subscribeNet } from "@/lib/offline/net";

interface AuthState {
  /** false tant que la session n'est pas connue */
  ready: boolean;
  /**
   * Vrai quand le compte est seulement « reconnu » : son jeton a expiré sans réseau et n'a pas pu être renouvelé.
   * Les écrans déjà consultés s'ouvrent en lecture ; rien ne part vers le serveur avant le retour du réseau.
   */
  offlineIdentity: boolean;
  userId: string | null;
  email: string | null;
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  signInWithMagicLink: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  // Dernier compte de l'appareil, quand sa session ne peut pas être vérifiée faute de réseau (src/lib/offline/identity.ts).
  const [fallback, setFallback] = useState<Identity | null>(null);

  useEffect(() => {
    let settled = false;
    // Sans réseau, le renouvellement d'un jeton expiré insiste une dizaine de secondes avant d'abandonner :
    // on n'attend pas pour ouvrir l'application au compte déjà connu de l'appareil.
    const early = window.setTimeout(
      () => {
        if (settled) return;
        const known = rememberedIdentity();
        if (!known) return;
        setFallback(known);
        setReady(true);
      },
      isOnline() ? 2500 : 0,
    );
    supabase.auth.getSession().then(({ data, error }) => {
      settled = true;
      window.clearTimeout(early);
      if (data.session) setDraftOwner(data.session.user.id);
      setSession(data.session);
      // Jeton expiré et serveur injoignable : la session est toujours sur l'appareil, seule sa vérification attend.
      setFallback(!data.session && error && isAuthRetryableFetchError(error) ? rememberedIdentity() : null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evt, s) => {
      // Les saisies non enregistrées gardées sur l'appareil sont propres à un compte, et effacées à la déconnexion.
      if (s) setDraftOwner(s.user.id);
      if (evt === "SIGNED_OUT") {
        clearAllDrafts("buildflow.draft.");
        setDraftOwner(null);
      }
      setSession(s);
      if (s || evt === "SIGNED_OUT") setFallback(null);
    });
    return () => {
      window.clearTimeout(early);
      sub.subscription.unsubscribe();
    };
  }, []);

  const recognizedOnly = !session && !!fallback;
  useEffect(() => {
    // Tant que la session n'est pas vérifiée, aucune lecture ne part (elle partirait sans compte et reviendrait vide).
    setAuthSuspended(recognizedOnly);
    if (!recognizedOnly) return;
    // Au retour du réseau, on redemande la session tout de suite au lieu d'attendre le prochain renouvellement automatique.
    return subscribeNet(() => {
      if (isOnline()) void supabase.auth.getSession().then(({ data }) => data.session && setSession(data.session));
    });
  }, [recognizedOnly]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      offlineIdentity: recognizedOnly,
      userId: session?.user.id ?? fallback?.id ?? null,
      email: session?.user.email ?? fallback?.email ?? null,
      signInWithPassword: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return error ? error.message : null;
      },
      signInWithMagicLink: async (email) => {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/app`, shouldCreateUser: false } });
        return error ? error.message : null;
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [ready, session, fallback, recognizedOnly],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const a = useContext(Ctx);
  if (!a) throw new Error("useAuth must be used within AuthProvider");
  return a;
};
