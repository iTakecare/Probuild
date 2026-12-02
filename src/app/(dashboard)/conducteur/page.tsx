import Header from "@/components/layout/Header";
import ConducteurPage from "@/components/modules/ConducteurPage";

export default function ConducteurRoute() {
  return (
    <>
      <Header title="Conducteur" subtitle="Journal de chantier et suivi quotidien terrain" />
      <div className="p-6 lg:p-8">
        <ConducteurPage />
      </div>
    </>
  );
}
