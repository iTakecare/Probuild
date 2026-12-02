import type { Metadata } from "next";
import Link from "next/link";
import { Space_Grotesk, IBM_Plex_Sans } from "next/font/google";
import { ArrowRight, Menu, Sparkles } from "lucide-react";
import { clsx } from "clsx";

const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display",
});

const body = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "BuildFlow | Pilotez vos chantiers comme une chaîne continue",
  description:
    "BuildFlow est une plateforme connectée (CRM, devis/factures, chantier, lots, sous-traitants, planning, portails, Peppol, DIU) pour éviter la double saisie, réduire les retards et protéger la marge.",
};

const navItems = [
  { href: "/buildflow", label: "Aperçu" },
  { href: "/buildflow/modules", label: "Modules" },
  { href: "/buildflow/tarifs", label: "Tarifs" },
  { href: "/buildflow#faq", label: "FAQ" },
];

export default function BuildflowMarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={clsx(display.variable, body.variable, "pb-marketing min-h-screen bg-[#fbf7f0] text-slate-950")}
    >
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(37,99,235,0.18),transparent_45%),radial-gradient(circle_at_85%_25%,rgba(249,115,22,0.14),transparent_40%),radial-gradient(circle_at_65%_85%,rgba(37,99,235,0.10),transparent_40%)]" />
        <div className="absolute inset-0 opacity-70 [background-image:linear-gradient(rgba(15,23,42,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.035)_1px,transparent_1px)] [background-size:48px_48px]" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#fbf7f0] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#fbf7f0] to-transparent" />
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-[#fbf7f0]/70 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/buildflow" className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-sm">
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="pb-display block text-sm font-extrabold tracking-tight text-slate-950 truncate">
                  BuildFlow
                </span>
                <span className="block text-[11px] text-slate-600 truncate">Plateforme connectée BTP</span>
              </span>
            </Link>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-white/70 border border-transparent hover:border-slate-200/70 transition-colors"
              >
                {i.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center justify-center px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-white/70 border border-transparent hover:border-slate-200/70 transition-colors"
            >
              Se connecter
            </Link>
            <Link
              href="/buildflow#contact"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl text-xs font-semibold text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(90deg, rgba(37,99,235,1) 0%, rgba(249,115,22,1) 100%)",
              }}
            >
              Demander une démo <ArrowRight className="w-4 h-4" />
            </Link>

            {/* Mobile menu */}
            <details className="md:hidden relative">
              <summary className="list-none cursor-pointer p-2 rounded-xl border border-slate-200/70 bg-white/60 hover:bg-white transition-colors">
                <span className="sr-only">Menu</span>
                <Menu className="w-5 h-5 text-slate-800" />
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200/70 bg-white/90 backdrop-blur-xl shadow-lg overflow-hidden">
                <div className="p-2">
                  {navItems.map((i) => (
                    <Link
                      key={i.href}
                      href={i.href}
                      className="block px-3 py-2 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      {i.label}
                    </Link>
                  ))}
                  <Link
                    href="/login"
                    className="mt-1 block px-3 py-2 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Se connecter
                  </Link>
                </div>
              </div>
            </details>
          </div>
        </div>
      </header>

      <main>{children}</main>

      <footer className="border-t border-slate-200/70 bg-[#fbf7f0]/70 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5">
            <p className="pb-display text-lg font-extrabold tracking-tight text-slate-950">BuildFlow</p>
            <p className="text-sm text-slate-600 mt-2 max-w-md">
              Une plateforme connectée pour industrialiser la gestion de chantier: marge, lots, planning, sous-traitants,
              facturation, documents, portails.
            </p>
          </div>
          <div className="md:col-span-3">
            <p className="text-xs font-semibold text-slate-800 uppercase tracking-wider">Produit</p>
            <div className="mt-3 space-y-2 text-sm">
              <Link className="block text-slate-700 hover:text-slate-950" href="/buildflow/modules">
                Modules
              </Link>
              <Link className="block text-slate-700 hover:text-slate-950" href="/buildflow/tarifs">
                Tarifs
              </Link>
              <Link className="block text-slate-700 hover:text-slate-950" href="/buildflow#architecture">
                Architecture
              </Link>
            </div>
          </div>
          <div className="md:col-span-4">
            <p className="text-xs font-semibold text-slate-800 uppercase tracking-wider">Contact</p>
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              <p>Belgique</p>
              <p>
                <Link className="underline underline-offset-2 hover:text-slate-950" href="/buildflow#contact">
                  Demander une démo
                </Link>
              </p>
              <p>
                <Link className="underline underline-offset-2 hover:text-slate-950" href="/register">
                  Créer un compte
                </Link>
              </p>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200/70">
          <div className="mx-auto max-w-6xl px-4 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-600">
            <p>© {new Date().getFullYear()} BuildFlow by <a href="https://vibecodestudio.io" target="_blank" rel="noopener noreferrer" className="hover:text-slate-950 underline underline-offset-2">Vibecodestudio.io</a> ( made with ❤️ and ☕️ ). Tous droits réservés.</p>
            <div className="flex items-center gap-4">
              <Link className="hover:text-slate-950" href="/buildflow/mentions-legales">
                Mentions légales
              </Link>
              <Link className="hover:text-slate-950" href="/buildflow/confidentialite">
                Confidentialité
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

