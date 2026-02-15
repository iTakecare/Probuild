import Header from "@/components/layout/Header";
import IAAssistantPage from "@/components/modules/IAAssistantPage";

export default function IARoute() {
  return (
    <>
      <Header title="Assistant IA" subtitle="Intelligence artificielle d'assistance" />
      <div className="p-6 lg:p-8">
        <IAAssistantPage />
      </div>
    </>
  );
}
