"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import ProjectDetail from "@/components/chantier/ProjectDetail";

export default function ChantierDetailRoute() {
  const params = useParams();
  const chantierId = params.id as string;

  return (
    <>
      <Header title="D\u00E9tail Chantier" subtitle="Suivi de projet" />
      <div className="p-6 lg:p-8">
        <ProjectDetail projectId={chantierId} />
      </div>
    </>
  );
}
