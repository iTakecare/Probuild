"use client";

import Header from "@/components/layout/Header";
import FactureEditor from "@/components/erp/FactureEditor";

export default function NouvelleFactureRoute() {
  return (
    <>
      <Header title="Nouvelle Facture" subtitle="Cr\u00E9er une facture" />
      <div className="p-6 lg:p-8">
        <FactureEditor />
      </div>
    </>
  );
}
