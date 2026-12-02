import Header from "@/components/layout/Header";
import MessagesPage from "@/components/modules/MessagesPage";

export default function Messages() {
  return (
    <>
      <Header title="Messages" subtitle="Tous vos échanges en un seul endroit" />
      <div className="p-6 lg:p-8">
        <MessagesPage />
      </div>
    </>
  );
}
