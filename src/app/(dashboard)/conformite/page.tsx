import Header from "@/components/layout/Header";
import ConformitePage from "@/components/modules/ConformitePage";

export default function ConformiteRoute() {
  return (
    <>
      <Header title="Conformité" subtitle="Vérification ONSS, BCE et agréments des sous-traitants" />
      <div className="p-6 lg:p-8">
        <ConformitePage />
      </div>
    </>
  );
}
