import Header from "@/components/layout/Header";
import RapportsPage from "@/components/modules/RapportsPage";

export default function RapportsRoute() {
  return (
    <>
      <Header title="Rapports & Analyses" subtitle="Tableaux de bord et statistiques" />
      <div className="p-6 lg:p-8">
        <RapportsPage />
      </div>
    </>
  );
}
