"use client";

import Header from "@/components/layout/Header";
import DevisEditor from "@/components/erp/DevisEditor";

export default function NouveauDevisRoute() {
  return (
    <>
      <Header title="Nouveau Devis" subtitle="Créer un nouveau devis" />
      <div className="p-6 lg:p-8">
        <DevisEditor />
      </div>
    </>
  );
}
