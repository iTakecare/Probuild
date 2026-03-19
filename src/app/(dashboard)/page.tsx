import Header from "@/components/layout/Header";
import DashboardPage from "@/components/dashboard/DashboardPage";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/probuild");
  }

  return (
    <>
      <Header title="Tableau de bord" subtitle="Vue d'ensemble de votre activité" />
      <div className="p-6 lg:p-8">
        <DashboardPage />
      </div>
    </>
  );
}
