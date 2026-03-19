import Sidebar from "@/components/layout/Sidebar";
import { Toaster } from "react-hot-toast";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-ui flex min-h-screen bg-dashboard-bg">
      <Sidebar />
      <main className="flex-1 ml-[260px] transition-all duration-300">
        {children}
      </main>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: "rgb(var(--bg-secondary))",
            color: "rgb(var(--text-primary))",
            border: "1px solid rgb(var(--bg-tertiary))",
            borderRadius: "12px",
            fontSize: "14px",
          },
          success: {
            iconTheme: { primary: "#22c55e", secondary: "#fff" },
          },
          error: {
            iconTheme: { primary: "#ef4444", secondary: "#fff" },
          },
        }}
      />
    </div>
  );
}
