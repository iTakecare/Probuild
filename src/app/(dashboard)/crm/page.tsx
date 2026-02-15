import Header from "@/components/layout/Header";
import CRMPage from "@/components/crm/CRMPage";

export default function CRMRoute() {
  return (
    <>
      <Header title="CRM - Gestion Clients" subtitle="Gérez vos prospects et clients" />
      <div className="p-6 lg:p-8">
        <CRMPage />
      </div>
    </>
  );
}
