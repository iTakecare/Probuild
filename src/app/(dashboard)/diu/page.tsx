import Header from "@/components/layout/Header";
import DIUPage from "@/components/modules/DIUPage";

export default function DIURoute() {
  return (
    <>
      <Header title="DIU automatique" subtitle="Dossier d'Intervention Ultérieure (Belgique)" />
      <div className="p-6 lg:p-8">
        <DIUPage />
      </div>
    </>
  );
}

