import Header from "@/components/layout/Header";
import SiteInternetPage from "@/components/modules/SiteInternetPage";

export default function SiteRoute() {
  return (
    <>
      <Header title="Site Internet" subtitle="Gestion de votre présence en ligne" />
      <div className="p-6 lg:p-8">
        <SiteInternetPage />
      </div>
    </>
  );
}
