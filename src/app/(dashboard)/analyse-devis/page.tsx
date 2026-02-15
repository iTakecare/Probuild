import Header from "@/components/layout/Header";
import AnalyseDevisPage from "@/components/modules/AnalyseDevisPage";

export default function AnalyseDevisRoute() {
  return (
    <>
      <Header title="Analyse automatique des devis" subtitle="Comparaison des offres sous-traitants" />
      <div className="p-6 lg:p-8">
        <AnalyseDevisPage />
      </div>
    </>
  );
}

