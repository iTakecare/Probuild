import Header from "@/components/layout/Header";
import MetreIAPage from "@/components/modules/MetreIAPage";

export default function MetreRoute() {
  return (
    <>
      <Header title="Métré IA" subtitle="Importer des plans et produire des quantités exploitables" />
      <div className="p-6 lg:p-8">
        <MetreIAPage />
      </div>
    </>
  );
}

