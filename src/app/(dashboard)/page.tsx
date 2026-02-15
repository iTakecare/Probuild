import Header from "@/components/layout/Header";
import DashboardPage from "@/components/dashboard/DashboardPage";

export default function Home() {
  return (
    <>
      <Header title="Tableau de bord" subtitle="Vue d'ensemble de votre activité" />
      <div className="p-6 lg:p-8">
        <DashboardPage />
      </div>
    </>
  );
}
