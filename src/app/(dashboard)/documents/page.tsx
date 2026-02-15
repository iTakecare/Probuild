import Header from "@/components/layout/Header";
import DocumentsPage from "@/components/modules/DocumentsPage";

export default function DocumentsRoute() {
  return (
    <>
      <Header title="Documents" subtitle="Gestion documentaire centralisée" />
      <div className="p-6 lg:p-8">
        <DocumentsPage />
      </div>
    </>
  );
}
