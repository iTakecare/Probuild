import Header from "@/components/layout/Header";
import ChantierPage from "@/components/chantier/ChantierPage";

export default function ChantiersRoute() {
  return (
    <>
      <Header title="Chantiers" subtitle="Suivi de vos projets de construction" />
      <div className="p-6 lg:p-8">
        <ChantierPage />
      </div>
    </>
  );
}
