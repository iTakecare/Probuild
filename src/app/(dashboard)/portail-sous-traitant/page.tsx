import Header from "@/components/layout/Header";
import PortailSousTraitantPage from "@/components/modules/PortailSousTraitantPage";

export default function PortailSousTraitantRoute() {
  return (
    <>
      <Header title="Portail Sous-traitant" subtitle="Interface externe securisee (par lot)" />
      <div className="p-6 lg:p-8">
        <PortailSousTraitantPage />
      </div>
    </>
  );
}

