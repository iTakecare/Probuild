import Header from "@/components/layout/Header";
import ReceptionPage from "@/components/modules/ReceptionPage";

export default function ReceptionRoute() {
  return (
    <>
      <Header title="Réception" subtitle="PV, réserves et clôture de chantier" />
      <div className="p-6 lg:p-8">
        <ReceptionPage />
      </div>
    </>
  );
}

