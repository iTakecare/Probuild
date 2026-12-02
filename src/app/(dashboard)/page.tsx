import Header from "@/components/layout/Header";
import DashboardPage from "@/components/dashboard/DashboardPage";
import ComptableDashboard from "@/components/dashboard/ComptableDashboard";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/buildflow");
  }

  // Check user role for dashboard variant
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const role = profile?.role || "admin";
  const isComptable = role === "comptable";

  const subtitles: Record<string, string> = {
    admin: "Vue d'ensemble de votre activité",
    conducteur: "Vos chantiers et suivi terrain",
    comptable: "Suivi financier et facturation",
    commercial: "Vue d'ensemble de votre activité",
    ouvrier: "Vos chantiers en cours",
  };

  return (
    <>
      <Header title="Tableau de bord" subtitle={subtitles[role] || subtitles.admin} />
      <div className="p-6 lg:p-8">
        {isComptable ? <ComptableDashboard /> : <DashboardPage />}
      </div>
    </>
  );
}
