import Header from "@/components/layout/Header";
import DevisPage from "@/components/erp/DevisPage";

export default function DevisRoute() {
  return (
    <>
      <Header title="Devis & Factures" subtitle="Gestion commerciale et facturation" />
      <div className="p-6 lg:p-8">
        <DevisPage />
      </div>
    </>
  );
}
