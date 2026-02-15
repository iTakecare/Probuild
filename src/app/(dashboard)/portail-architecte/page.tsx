import Header from "@/components/layout/Header";
import PortailArchitectePage from "@/components/modules/PortailArchitectePage";

export default function PortailArchitecteRoute() {
  return (
    <>
      <Header title="Portail Architecte" subtitle="Validation independante et securisation des paiements" />
      <div className="p-6 lg:p-8">
        <PortailArchitectePage />
      </div>
    </>
  );
}

