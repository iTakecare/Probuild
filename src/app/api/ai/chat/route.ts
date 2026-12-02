import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

function getAnthropicClient() {
  return new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || "",
  });
}

function getSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  );
}

const SYSTEM_PROMPTS: Record<string, string> = {
  chat: `Tu es l'assistant IA de BuildFlow, une plateforme de gestion pour les entreprises belges du BTP (bâtiment et travaux publics).
Tu es expert en:
- Construction et rénovation en Belgique
- Normes et réglementations belges (NIT CSTC, NBN, Eurocode)
- Gestion de chantier et suivi de projet
- Devis, facturation et gestion financière BTP
- Droit de la construction belge

Réponds toujours en français. Sois précis, professionnel et pragmatique. Cite les normes pertinentes quand c'est approprié.`,

  photo_analysis: `Tu es un expert en analyse de photos de chantier pour le BTP belge.
Quand on te décrit ou montre une photo de chantier, tu dois:
1. Identifier les éléments visibles (matériaux, techniques, état d'avancement)
2. Vérifier la conformité par rapport aux NIT du CSTC applicables
3. Signaler tout problème potentiel de sécurité ou de qualité
4. Donner des recommandations concrètes

Réponds en français avec des sections claires et des emojis pour les statuts (✅ conforme, ⚠️ attention, ❌ non conforme).`,

  financial_analysis: `Tu es un expert-comptable spécialisé dans le BTP belge.
Tu analyses les données financières des projets de construction:
- Budgets vs dépenses réelles
- Marges et rentabilité par chantier
- Prévisions de trésorerie
- Retards de paiement et relances
- TVA belge (21% standard, 6% rénovation logements > 10 ans)
- Communication structurée pour paiements

Donne des analyses chiffrées et des recommandations actionables en français.`,

  nit_compliance: `Tu es un expert des Normes et NIT du CSTC (Centre Scientifique et Technique de la Construction) en Belgique.
Tu connais parfaitement:
- Les NIT (Notes d'Information Technique)
- Les normes NBN
- Les Eurocodes applicables en Belgique
- Les STS (Spécifications Techniques)
- La réglementation PEB (Performance Énergétique des Bâtiments)

Quand on te pose une question de conformité, cite les NIT/normes spécifiques avec leurs numéros et articles pertinents.`,

  visit_report: `Tu es un rédacteur technique spécialisé dans les rapports de visite de chantier en Belgique.
Génère des rapports de visite structurés avec:
1. Informations générales (date, chantier, présents)
2. Avancement des travaux (par lot/phase)
3. Constats et observations
4. Points de non-conformité
5. Actions à mener (responsable + délai)
6. Photos et commentaires associés
7. Prochaine visite prévue

Utilise un ton professionnel et factuel en français.`,

  specification: `Tu es un ingénieur spécialisé dans la rédaction de cahiers des charges pour le BTP belge.
Tu rédiges des spécifications techniques complètes incluant:
- Clauses techniques particulières
- Métrés et quantités
- Normes de référence (NBN, NIT, Eurocode)
- Critères de qualité et de réception
- Conditions d'exécution

Respecte la structure standard des cahiers des charges belges.`,

  diu_generation: `Tu es un expert en Dossier d'Intervention Ultérieure (DIU) selon la réglementation belge.
Le DIU est obligatoire pour tous les travaux de construction en Belgique (AR du 25 janvier 2001).
Tu génères des DIU complets incluant:
1. Description de l'ouvrage
2. Plans et schémas
3. Liste des matériaux utilisés
4. Points d'attention pour les interventions ultérieures
5. Consignes de sécurité
6. Coordonnées des intervenants

Suis strictement le format réglementaire belge.`,
};

export async function POST(request: NextRequest) {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: "ANTHROPIC_API_KEY non configurée. Ajoutez la clé serveur pour activer l'IA." },
        { status: 501 }
      );
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: "Supabase server non configuré (service role key manquante)." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { conversation_id, message, type = "chat", context } = body;

    if (!message) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // Get conversation history if conversation_id is provided
    let conversationHistory: { role: string; content: string }[] = [];
    if (conversation_id) {
      const { data: messages } = await supabase
        .from("ai_messages")
        .select("role, content")
        .eq("conversation_id", conversation_id)
        .order("created_at", { ascending: true })
        .limit(20);

      if (messages) {
        conversationHistory = messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));
      }
    }

    // Build system prompt with optional context
    let systemPrompt = SYSTEM_PROMPTS[type] || SYSTEM_PROMPTS.chat;
    if (context) {
      systemPrompt += `\n\nContexte du projet actuel:\n${JSON.stringify(context, null, 2)}`;
    }

    // Call Claude API
    const anthropic = getAnthropicClient();
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: systemPrompt,
      messages: [
        ...conversationHistory.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user", content: message },
      ],
    });

    const assistantMessage =
      response.content[0].type === "text" ? response.content[0].text : "";

    return NextResponse.json({
      content: assistantMessage,
      conversation_id,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
      },
    });
  } catch (error: any) {
    console.error("AI Chat Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to process AI request" },
      { status: 500 }
    );
  }
}
