import { createClient } from "@/lib/supabase/client";
import type { AIConversation, AIMessage } from "@/lib/types";
import type { Json } from "@/lib/types/database";

const supabase = createClient();

export async function getConversations(companyId: string, userId: string): Promise<AIConversation[]> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("*")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) throw error;
  return (data || []) as AIConversation[];
}

export async function getConversation(id: string) {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("*, messages:ai_messages(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data;
}

export async function createConversation(data: {
  company_id: string;
  user_id: string;
  title?: string;
  type?: string;
  project_id?: string;
}): Promise<AIConversation> {
  const { data: conv, error } = await supabase
    .from("ai_conversations")
    .insert(data)
    .select()
    .single();

  if (error) throw error;
  return conv as AIConversation;
}

export async function addMessage(data: {
  conversation_id: string;
  role: string;
  content: string;
  attachments?: Json;
  tokens_used?: number | null;
}): Promise<AIMessage> {
  const { data: msg, error } = await supabase
    .from("ai_messages")
    .insert(data)
    .select()
    .single();

  if (error) throw error;

  // Touch conversation to update its timestamp
  // The updated_at trigger fires on any update
  const { data: conv } = await supabase
    .from("ai_conversations")
    .select("title")
    .eq("id", data.conversation_id)
    .single();
  if (conv) {
    await supabase
      .from("ai_conversations")
      .update({ title: conv.title })
      .eq("id", data.conversation_id);
  }

  return msg as AIMessage;
}

export async function sendChatMessage(
  conversationId: string,
  message: string,
  type: string = "chat",
  projectId?: string
): Promise<{ content: string; usage?: { input_tokens: number; output_tokens: number } }> {
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      conversation_id: conversationId,
      message,
      type,
      project_id: projectId,
    }),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error || "Erreur IA");
  }

  const data = await response.json();
  return { content: data.content || data.response || "", usage: data.usage };
}
