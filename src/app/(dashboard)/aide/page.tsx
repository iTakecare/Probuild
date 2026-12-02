import Header from "@/components/layout/Header";
import AidePage from "@/components/modules/AidePage";

export default function AideRoute() {
  return (
    <>
      <Header title="Aide & Architecture" subtitle="Comment BuildFlow connecte tous les modules" />
      <div className="p-6 lg:p-8">
        <AidePage />
      </div>
    </>
  );
}

