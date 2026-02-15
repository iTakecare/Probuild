"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import FactureEditor from "@/components/erp/FactureEditor";

export default function FactureDetailRoute() {
  const params = useParams();
  const factureId = params.id as string;

  return (
    <>
      <Header title="Modifier la Facture" subtitle="Informations et paiements" />
      <div className="p-6 lg:p-8">
        <FactureEditor factureId={factureId} />
      </div>
    </>
  );
}
