"use client";

import { useParams } from "next/navigation";
import Header from "@/components/layout/Header";
import ReportDetailPage from "@/components/modules/ReportDetailPage";

export default function RapportDetailRoute() {
  const params = useParams();
  const reportId = params.id as string;

  return (
    <>
      <Header title="Rapport" subtitle="Lecture et export" />
      <div className="p-6 lg:p-8">
        <ReportDetailPage reportId={reportId} />
      </div>
    </>
  );
}

