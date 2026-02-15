import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getConversations,
  getConversation,
  createConversation,
  addMessage,
  sendChatMessage,
} from "@/lib/api/ai";
import { useAuth } from "./useAuth";

export function useConversations() {
  const { companyId, user } = useAuth();
  return useQuery({
    queryKey: ["ai", "conversations", companyId],
    queryFn: () => getConversations(companyId!, user?.id!),
    enabled: !!companyId && !!user?.id,
  });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: ["ai", "conversation", id],
    queryFn: () => getConversation(id!),
    enabled: !!id,
  });
}

export function useCreateConversation() {
  const queryClient = useQueryClient();
  const { companyId, user } = useAuth();
  return useMutation({
    mutationFn: (data: { title: string; type?: string }) =>
      createConversation({
        company_id: companyId!,
        user_id: user?.id!,
        title: data.title,
        type: data.type || "chat",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ai", "conversations"] });
    },
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conversationId,
      message,
      type,
    }: {
      conversationId: string;
      message: string;
      type?: string;
    }) => {
      // Save user message
      await addMessage({
        conversation_id: conversationId,
        role: "user",
        content: message,
      });

      // Send to AI API and get response
      const response = await sendChatMessage(conversationId, message, type);

      // Save assistant message
      await addMessage({
        conversation_id: conversationId,
        role: "assistant",
        content: response.content,
      });

      return response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["ai", "conversation", variables.conversationId],
      });
    },
  });
}

export function useAddMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { conversation_id: string; role: string; content: string }) =>
      addMessage(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["ai", "conversation", variables.conversation_id],
      });
    },
  });
}
