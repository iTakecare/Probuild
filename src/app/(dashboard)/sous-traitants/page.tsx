import Header from "@/components/layout/Header";
import SousTraitantsPage from "@/components/modules/SousTraitantsPage";

export default function SousTraitantsRoute() {
  return (
    <>
      <Header title="Sous-traitants" subtitle="Annuaire et consultations par lot" />
      <div className="p-6 lg:p-8">
        <SousTraitantsPage />
      </div>
    </>
  );
}

