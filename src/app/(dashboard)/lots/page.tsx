import Header from "@/components/layout/Header";
import LotsPage from "@/components/modules/LotsPage";

export default function LotsRoute() {
  return (
    <>
      <Header title="Structure des lots" subtitle="Organiser le chantier par corps de métier" />
      <div className="p-6 lg:p-8">
        <LotsPage />
      </div>
    </>
  );
}

