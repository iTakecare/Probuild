import type { Metadata } from "next";
import "./globals.css";
import QueryProvider from "@/providers/QueryProvider";
import AuthProvider from "@/providers/AuthProvider";
import { cookies } from "next/headers";
import Script from "next/script";
import { normalizeThemePreference } from "@/lib/theme";

export const metadata: Metadata = {
  title: "BuildFlow - Plateforme Intelligente BTP",
  description: "Plateforme intelligente connectée pour le BTP - CRM, ERP, Application Chantier, IA",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const cookieTheme = normalizeThemePreference(cookieStore.get("pb_theme")?.value) || "light";
  const htmlClassName = cookieTheme === "system" ? undefined : cookieTheme;

  return (
    <html lang="fr" className={htmlClassName} suppressHydrationWarning>
      <body className="antialiased">
        <Script
          id="pb-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k='pb_theme';var p=null;try{p=localStorage.getItem(k)}catch(e){};if(p!=='dark'&&p!=='light'&&p!=='system'){var m=document.cookie.match(new RegExp('(?:^|; )'+k+'=([^;]*)'));p=m?decodeURIComponent(m[1]):null;}if(p!=='dark'&&p!=='light'&&p!=='system')p='light';var r=document.documentElement;r.classList.remove('dark','light');if(p==='dark')r.classList.add('dark');else if(p==='light')r.classList.add('light');}catch(e){}})();`,
          }}
        />
        <QueryProvider>
          <AuthProvider>
            {children}
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
