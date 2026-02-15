import Header from "@/components/layout/Header";
import MargePage from "@/components/modules/MargePage";

export default function MargeRoute() {
  return (
    <>
      <Header title="Marge & rentabilité" subtitle="Pilotage par chantier et par lot" />
      <div className="p-6 lg:p-8">
        <MargePage />
      </div>
    </>
  );
}

