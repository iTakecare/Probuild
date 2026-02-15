"use client";

import Header from "@/components/layout/Header";
import ChantierForm from "@/components/chantier/ChantierForm";

export default function NouveauChantierRoute() {
  return (
    <>
      <Header title="Nouveau Chantier" subtitle="Cr\u00E9er un nouveau projet" />
      <div className="p-6 lg:p-8">
        <ChantierForm />
      </div>
    </>
  );
}
