"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import DevisEditor from "@/components/erp/DevisEditor";

export default function DevisDetailRoute() {
  const params = useParams();
  const devisId = params.id as string;

  return (
    <>
      <Header title="Modifier le Devis" subtitle="Consultation et modification" />
      <div className="p-6 lg:p-8">
        <DevisEditor devisId={devisId} />
      </div>
    </>
  );
}
