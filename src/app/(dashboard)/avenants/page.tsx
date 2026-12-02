import Header from "@/components/layout/Header";
import AvenantsPage from "@/components/modules/AvenantsPage";

export default function AvenantsRoute() {
  return (
    <>
      <Header title="Avenants" subtitle="Gestion des modifications contractuelles et leur impact" />
      <div className="p-6 lg:p-8">
        <AvenantsPage />
      </div>
    </>
  );
}
