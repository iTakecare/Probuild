"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Workflow, Mail, Lock, Eye, EyeOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // Supabase Auth login
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        setError(authError.message === "Invalid login credentials"
          ? "Email ou mot de passe incorrect"
          : authError.message
        );
        return;
      }

      // Auth successful - use API to determine redirect (bypasses RLS)
      const redirectRes = await fetch("/api/portal/redirect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: authData.user.id,
          email: authData.user.email,
        }),
      });

      if (redirectRes.ok) {
        const { redirect } = await redirectRes.json();
        router.push(redirect);
        router.refresh();
        return;
      }

      // Fallback
      router.push("/");
      router.refresh();
    } catch {
      setError("Erreur de connexion. Veuillez réessayer.");
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    if (!email) {
      setError("Veuillez entrer votre email");
      return;
    }
    setLoading(true);
    setError("");

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/api/auth/callback` },
      });

      if (error) {
        setError(error.message);
      } else {
        setError("");
        alert("Un lien de connexion a été envoyé à votre email !");
      }
    } catch {
      setError("Erreur lors de l'envoi du lien.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fadeIn">
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center mx-auto mb-4">
          <Workflow className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-2xl font-bold" style={{ color: "rgb(var(--text-primary))" }}>BuildFlow</h1>
        <p className="text-sm mt-1" style={{ color: "rgb(var(--text-muted))" }}>Connectez-vous à votre plateforme</p>
      </div>

      <div className="rounded-2xl border p-8 shadow-sm" style={{ backgroundColor: "rgb(var(--bg-secondary))", borderColor: "rgb(var(--border-color))" }}>
        <form onSubmit={handleLogin} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-600">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>Email</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 z-10 pointer-events-none" style={{ color: "rgb(var(--text-muted))" }} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre@email.be"
                className="input-field"
                style={{ paddingLeft: "3rem" }}
                autoComplete="username"
                data-1p-ignore
                data-lpignore="true"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium mb-1.5 block" style={{ color: "rgb(var(--text-secondary))" }}>Mot de passe</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 z-10 pointer-events-none" style={{ color: "rgb(var(--text-muted))" }} />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Votre mot de passe"
                className="input-field"
                style={{ paddingLeft: "3rem", paddingRight: "3rem" }}
                autoComplete="current-password"
                data-1p-ignore
                data-lpignore="true"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: "rgb(var(--text-muted))" }}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2" style={{ color: "rgb(var(--text-muted))" }}>
              <input type="checkbox" className="rounded border-slate-300" />
              Se souvenir de moi
            </label>
            <Link href="/forgot-password" className="text-blue-500 hover:text-blue-600 transition-colors">
              Mot de passe oublié ?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full justify-center py-3 text-sm bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-xl transition-all duration-200 flex items-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Se connecter"}
          </button>
        </form>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t" style={{ borderColor: "rgb(var(--border-color))" }} />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-3" style={{ backgroundColor: "rgb(var(--bg-secondary))", color: "rgb(var(--text-muted))" }}>ou</span>
          </div>
        </div>

        <button
          onClick={handleMagicLink}
          disabled={loading}
          className="btn-secondary w-full justify-center py-3 text-sm"
        >
          <Mail className="w-4 h-4" />
          Recevoir un lien de connexion
        </button>

        <p className="text-center text-xs mt-6" style={{ color: "rgb(var(--text-muted))" }}>
          Pas encore de compte ?{" "}
          <Link href="/register" className="text-blue-500 hover:text-blue-600 transition-colors font-medium">
            Créer un compte
          </Link>
        </p>
        <p className="text-center text-xs mt-2" style={{ color: "rgb(var(--text-muted))" }}>
          Vous découvrez BuildFlow ?{" "}
          <Link href="/buildflow" className="text-blue-500 hover:text-blue-600 transition-colors font-medium">
            Voir le site
          </Link>
        </p>
      </div>
    </div>
  );
}
