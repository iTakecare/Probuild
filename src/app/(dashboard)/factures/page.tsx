import Header from "@/components/layout/Header";
import FacturesPage from "@/components/erp/FacturesPage";

export default function FacturesRoute() {
  return (
    <>
      <Header title="Factures" subtitle="Gestion de la facturation" />
      <div className="p-6 lg:p-8">
        <FacturesPage />
      </div>
    </>
  );
}
