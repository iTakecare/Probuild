import Header from "@/components/layout/Header";
import PortailClientPage from "@/components/modules/PortailClientPage";

export default function PortailRoute() {
  return (
    <>
      <Header title="Portail Client" subtitle="Accès sécurisé pour vos clients" />
      <div className="p-6 lg:p-8">
        <PortailClientPage />
      </div>
    </>
  );
}
