"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Brain,
  Send,
  Paperclip,
  Sparkles,
  Camera,
  FileText,
  BarChart3,
  AlertTriangle,
  Lightbulb,
  Zap,
  MessageSquare,
  Plus,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";
import { useQuery } from "@tanstack/react-query";
import { useConversations, useConversation, useCreateConversation, useSendMessage } from "@/lib/hooks/useAI";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatRelativeTime, getInitials } from "@/lib/utils/format";

const quickActions = [
  { icon: Camera, label: "Analyser photo chantier", type: "photo_analysis", color: "text-blue-400 bg-blue-500/10" },
  { icon: FileText, label: "Générer rapport visite", type: "visit_report", color: "text-green-400 bg-green-500/10" },
  { icon: BarChart3, label: "Analyse financière", type: "financial_analysis", color: "text-purple-400 bg-purple-500/10" },
  { icon: AlertTriangle, label: "Vérifier conformité NIT", type: "nit_compliance", color: "text-orange-400 bg-orange-500/10" },
  { icon: Lightbulb, label: "Compléter cahier des charges", type: "specification", color: "text-cyan-400 bg-cyan-500/10" },
  { icon: Zap, label: "Générer DIU", type: "diu_generation", color: "text-pink-400 bg-pink-500/10" },
];

export default function IAAssistantPage() {
  const { user, profile } = useAuth();
  const [input, setInput] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<{ role: string; content: string; timestamp: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: conversations } = useConversations();
  const { data: activeConversation } = useConversation(activeConversationId || undefined);
  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();

  const { data: aiStatus } = useQuery({
    queryKey: ["ai", "status"],
    queryFn: async () => {
      const res = await fetch("/api/ai/status", { method: "GET" });
      return (await res.json()) as any;
    },
    staleTime: 60_000,
  });

  const aiEnabled = Boolean(aiStatus?.enabled);

  const userInitials = profile
    ? getInitials(profile.first_name || "", profile.last_name || "")
    : "U";

  const messages = activeConversation?.messages || localMessages;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (messageType?: string) => {
    if (!input.trim() && !messageType) return;

    const userMessage = input.trim() || `[Action: ${messageType}]`;
    const timestamp = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

    setLocalMessages((prev) => [...prev, { role: "user", content: userMessage, timestamp }]);
    setInput("");

    try {
      if (!aiEnabled) {
        setLocalMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              "IA désactivée: la clé serveur ANTHROPIC_API_KEY n'est pas configurée. Configurez-la pour activer l'assistant (Paramètres serveur).",
            timestamp: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        return;
      }

      let conversationId = activeConversationId;

      if (!conversationId) {
        const conv = await createConversation.mutateAsync({
          title: userMessage.substring(0, 100),
          type: messageType || "chat",
        });
        conversationId = conv.id;
        setActiveConversationId(conversationId);
      }

      const response = await sendMessage.mutateAsync({
        conversationId,
        message: userMessage,
        type: messageType,
      });

      setLocalMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: response.content,
          timestamp: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } catch (error) {
      setLocalMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Désolé, une erreur s'est produite. Vérifiez la configuration IA et réessayez.",
          timestamp: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    }
  };

  const startNewConversation = () => {
    setActiveConversationId(null);
    setLocalMessages([]);
  };

  const selectConversation = (id: string) => {
    setActiveConversationId(id);
    setLocalMessages([]);
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-140px)] animate-fadeIn">
      {/* Chat Area */}
      <div className="flex-1 flex flex-col glass-card overflow-hidden">
        {/* Chat Header */}
        <div className="flex items-center gap-3 p-4 border-b border-dashboard-border">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">Assistant IA BuildFlow</h3>
            <p className="text-xs text-slate-500">Analyse technique, administrative et financière</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={startNewConversation}
              className="btn-secondary text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Nouvelle conversation
            </button>
            <div className="flex items-center gap-1.5">
              <div className={clsx("w-2 h-2 rounded-full", aiEnabled ? "bg-green-500 animate-pulse" : "bg-orange-500")} />
              <span className={clsx("text-xs", aiEnabled ? "text-green-400" : "text-orange-300")}>
                {aiEnabled ? "En ligne" : "Désactivé"}
              </span>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <Brain className="w-16 h-16 text-slate-700 mb-4" />
              <h3 className="text-lg font-semibold text-white mb-2">Assistant IA BuildFlow</h3>
              <p className="text-sm text-slate-500 max-w-md">
                Posez-moi une question sur vos chantiers, la conformité NIT, l&apos;analyse financière ou demandez-moi de générer un rapport.
              </p>
            </div>
          )}

          {(messages as any[]).map((message: any, idx: number) => (
            <div
              key={message.id || idx}
              className={clsx(
                "flex gap-3",
                message.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              {message.role === "assistant" && (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center flex-shrink-0">
                  <Brain className="w-4 h-4 text-white" />
                </div>
              )}
              <div
                className={clsx(
                  "max-w-[70%] rounded-2xl p-4",
                  message.role === "user"
                    ? "bg-accent-blue/20 border border-accent-blue/20"
                    : "bg-dashboard-card border border-dashboard-border"
                )}
              >
                <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                  {message.content}
                </p>
                <p className="text-[10px] text-slate-600 mt-2">
                  {message.timestamp || (message.created_at ? new Date(message.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "")}
                </p>
              </div>
              {message.role === "user" && (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-blue/20 to-accent-purple/20 flex items-center justify-center flex-shrink-0 text-xs font-bold text-accent-blue border border-accent-blue/10">
                  {userInitials}
                </div>
              )}
            </div>
          ))}

          {sendMessage.isPending && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-blue to-accent-purple flex items-center justify-center flex-shrink-0">
                <Brain className="w-4 h-4 text-white" />
              </div>
              <div className="bg-dashboard-card border border-dashboard-border rounded-2xl p-4">
                <div className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-accent-blue animate-spin" />
                  <span className="text-sm text-slate-400">Réflexion en cours...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-4 border-t border-dashboard-border">
          <div className="flex items-center gap-3">
            <button className="p-2.5 rounded-xl bg-dashboard-card border border-dashboard-border hover:bg-dashboard-cardHover transition-all">
              <Paperclip className="w-4 h-4 text-slate-400" />
            </button>
            <div className="flex-1 relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
                placeholder="Posez votre question à l'IA..."
                className="input-field pr-12"
                disabled={sendMessage.isPending}
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || sendMessage.isPending}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg bg-accent-blue hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4 text-white" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar */}
      <div className="w-72 space-y-4 flex-shrink-0">
        {/* Quick Actions */}
        <div className="glass-card p-5">
          <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent-blue" />
            Actions rapides IA
          </h3>
          <div className="space-y-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  setInput(`[${action.label}] `);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-dashboard-cardHover border border-transparent hover:border-dashboard-border transition-all group"
              >
                <div className={clsx("w-9 h-9 rounded-lg flex items-center justify-center", action.color)}>
                  <action.icon className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium text-slate-400 group-hover:text-white transition-colors text-left">
                  {action.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Conversations */}
        <div className="glass-card p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Historique récent</h3>
          <div className="space-y-2">
            {(conversations || []).slice(0, 5).map((conv: any) => (
              <button
                key={conv.id}
                onClick={() => selectConversation(conv.id)}
                className={clsx(
                  "w-full text-left p-2.5 rounded-lg hover:bg-dashboard-cardHover transition-all",
                  activeConversationId === conv.id && "bg-dashboard-cardHover"
                )}
              >
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                  <span className="text-xs text-slate-500 truncate">{conv.title}</span>
                </div>
                {conv.created_at && (
                  <p className="text-[10px] text-slate-700 mt-0.5 ml-5">
                    {formatRelativeTime(conv.created_at)}
                  </p>
                )}
              </button>
            ))}
            {(!conversations || conversations.length === 0) && (
              <p className="text-xs text-slate-600 text-center py-2">Aucune conversation</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
