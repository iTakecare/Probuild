"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import ClientDetail from "@/components/crm/ClientDetail";

export default function ClientDetailRoute() {
  const params = useParams();
  const clientId = params.id as string;

  return (
    <>
      <Header title="Détail Client" subtitle="Informations et historique" />
      <div className="p-6 lg:p-8">
        <ClientDetail clientId={clientId} />
      </div>
    </>
  );
}
