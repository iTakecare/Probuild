"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import SitePageEditor from "@/components/modules/SitePageEditor";

export default function SitePageDetailRoute() {
  const params = useParams();
  const pageId = params.id as string;

  return (
    <>
      <Header title="Éditeur de page" subtitle="Contenu par blocs + publication" />
      <div className="p-6 lg:p-8">
        <SitePageEditor pageId={pageId} />
      </div>
    </>
  );
}

