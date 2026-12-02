"use client";

import React, { useEffect, useState } from "react";
import {
  MessageSquare,
  User,
  HardHat,
  Building2,
  Search,
  Filter,
  Clock,
  CheckCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { clsx } from "clsx";

interface Message {
  id: string;
  type: "client" | "subcontractor" | "architect";
  sender_name: string;
  content: string;
  created_at: string;
  is_read: boolean;
  project_name: string;
  portal_type: string;
}

const typeConfig = {
  client: { label: "Client", icon: User, color: "text-blue-400", bg: "bg-blue-500/10" },
  subcontractor: { label: "Sous-traitant", icon: HardHat, color: "text-orange-400", bg: "bg-orange-500/10" },
  architect: { label: "Architecte", icon: Building2, color: "text-purple-400", bg: "bg-purple-500/10" },
};

export default function MessagesPage() {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "client" | "subcontractor" | "architect">("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function fetchMessages() {
      const supabase = createClient();
      const companyId = profile?.company_id;
      if (!companyId) return;

      // Fetch client portal messages
      const { data: clientMsgs } = await supabase
        .from("client_portal_messages")
        .select("id, sender_type, sender_name, content, created_at, is_read, portal:client_portals(project:projects(name))")
        .eq("sender_type", "client")
        .order("created_at", { ascending: false })
        .limit(50);

      // Fetch subcontractor messages
      const { data: stMsgs } = await supabase
        .from("subcontractor_messages")
        .select("id, sender_type, sender_name, content, created_at, is_read, consultation:subcontractor_consultations(project:projects(name))")
        .eq("company_id", companyId)
        .eq("sender_type", "supplier")
        .order("created_at", { ascending: false })
        .limit(50);

      const allMessages: Message[] = [];

      (clientMsgs || []).forEach((m: any) => {
        allMessages.push({
          id: m.id,
          type: "client",
          sender_name: m.sender_name || "Client",
          content: m.content,
          created_at: m.created_at,
          is_read: m.is_read,
          project_name: m.portal?.project?.name || "—",
          portal_type: "client",
        });
      });

      (stMsgs || []).forEach((m: any) => {
        allMessages.push({
          id: m.id,
          type: "subcontractor",
          sender_name: m.sender_name || "Sous-traitant",
          content: m.content,
          created_at: m.created_at,
          is_read: m.is_read,
          project_name: m.consultation?.project?.name || "—",
          portal_type: "subcontractor",
        });
      });

      allMessages.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setMessages(allMessages);
      setIsLoading(false);
    }

    fetchMessages();
  }, [profile?.company_id]);

  const filteredMessages = messages
    .filter((m) => filter === "all" || m.type === filter)
    .filter(
      (m) =>
        !searchQuery ||
        m.sender_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.project_name.toLowerCase().includes(searchQuery.toLowerCase())
    );

  const unreadCount = messages.filter((m) => !m.is_read).length;

  const formatDate = (date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (mins < 1) return "À l'instant";
    if (mins < 60) return `Il y a ${mins} min`;
    if (hours < 24) return `Il y a ${hours}h`;
    if (days < 7) return `Il y a ${days}j`;
    return d.toLocaleDateString("fr-BE", { day: "numeric", month: "short" });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Stats bar */}
      <div className="flex items-center gap-4">
        <div className="glass-card px-4 py-2 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-accent-blue" />
          <span className="text-sm text-white font-medium">{messages.length} messages</span>
        </div>
        {unreadCount > 0 && (
          <div className="glass-card px-4 py-2 flex items-center gap-2 border-orange-500/20">
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
            <span className="text-sm text-orange-400 font-medium">{unreadCount} non lu{unreadCount > 1 ? "s" : ""}</span>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex-1 relative min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Rechercher dans les messages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input-field pl-10"
          />
        </div>
        <div className="flex gap-1">
          {(["all", "client", "subcontractor", "architect"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={clsx(
                "text-xs px-3 py-2 rounded-lg font-medium transition-colors",
                filter === f
                  ? "bg-accent-blue text-white"
                  : "bg-dashboard-card text-slate-400 hover:text-white border border-dashboard-border"
              )}
            >
              {f === "all" ? "Tous" : typeConfig[f].label + "s"}
            </button>
          ))}
        </div>
      </div>

      {/* Messages list */}
      <div className="space-y-2">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="glass-card p-4 animate-pulse">
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-700/50" />
                <div className="flex-1">
                  <div className="h-4 w-32 bg-slate-700/50 rounded mb-2" />
                  <div className="h-3 w-full bg-slate-700/30 rounded" />
                </div>
              </div>
            </div>
          ))
        ) : filteredMessages.length === 0 ? (
          <div className="glass-card p-12 text-center">
            <MessageSquare className="w-12 h-12 mx-auto text-slate-600 mb-3" />
            <p className="text-sm text-slate-400">Aucun message</p>
            <p className="text-xs text-slate-600 mt-1">Les messages de vos portails apparaîtront ici.</p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const config = typeConfig[msg.type];
            const Icon = config.icon;
            return (
              <div
                key={msg.id}
                className={clsx(
                  "glass-card p-4 transition-colors hover:bg-dashboard-cardHover cursor-pointer",
                  !msg.is_read && "border-l-2 border-l-accent-blue"
                )}
              >
                <div className="flex gap-3">
                  <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0", config.bg)}>
                    <Icon className={clsx("w-5 h-5", config.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">{msg.sender_name}</span>
                        <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", config.bg, config.color)}>
                          {config.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {msg.is_read ? (
                          <CheckCheck className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-accent-blue" />
                        )}
                        <span className="text-[11px] text-slate-500">{formatDate(msg.created_at)}</span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-300 mt-1 line-clamp-2">{msg.content}</p>
                    <div className="flex items-center gap-1 mt-2">
                      <Building2 className="w-3 h-3 text-slate-600" />
                      <span className="text-[11px] text-slate-500">{msg.project_name}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
