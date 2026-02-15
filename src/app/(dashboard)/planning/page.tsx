import Header from "@/components/layout/Header";
import PlanningPage from "@/components/modules/PlanningPage";

export default function PlanningRoute() {
  return (
    <>
      <Header title="Planning" subtitle="Planification et affectation des équipes" />
      <div className="p-6 lg:p-8">
        <PlanningPage />
      </div>
    </>
  );
}
