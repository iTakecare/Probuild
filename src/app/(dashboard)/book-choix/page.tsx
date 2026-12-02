import Header from "@/components/layout/Header";
import BookChoixPage from "@/components/modules/BookChoixPage";

export default function BookChoixRoute() {
  return (
    <>
      <Header title="Book des Choix" subtitle="Suivi des choix matériaux et finitions par le client" />
      <div className="p-6 lg:p-8">
        <BookChoixPage />
      </div>
    </>
  );
}
