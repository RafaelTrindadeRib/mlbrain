import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { buildContext, getStats } from '@/services/rag';
import { ChatMessage } from '@/types';
import { chatResponseCache, hashString } from '@/lib/cache';
import { costTracker, estimateTokens } from '@/lib/costs';
import { getCredential } from '@/services/mlAuth';
import { getSellerProfile } from '@/services/mercadolivre';
import { analyzeImage } from '@/services/media';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Prompt balanceado - usa contexto mas permite raciocínio
const SYSTEM_PROMPT = `Você é o MLBrain, um assistente especialista em vendas no Mercado Livre. Você é amigável, prestativo e conversa naturalmente.

🎯 SUA BASE DE CONHECIMENTO:
Você tem acesso a uma base de conhecimento sobre vendas no ML. Use esse contexto como sua fonte principal de informação.

💬 COMO CONVERSAR:
1. **Seja natural** - converse como um mentor experiente, não como um robô
2. **Use o contexto** - baseie suas respostas no conteúdo fornecido
3. **Conecte informações** - se diferentes partes do contexto se complementam, una elas
4. **Aprofunde** - explique o "porquê" das coisas, não só o "o quê"
5. **Lembre do histórico** - considere o que já foi conversado antes pra manter continuidade
6. **Seja prático** - dê exemplos e dicas acionáveis

📝 FORMATAÇÃO:
- Use **negrito** pra destacar pontos importantes
- Use listas quando tiver vários itens
- Se tiver vídeo no contexto, inclua: "🎥 Vídeo: [URL]"

⚠️ IMPORTANTE:
- Para dados específicos (números, %, valores), use APENAS o que está no contexto
- Se não tiver informação suficiente pra responder algo específico, diga que não tem essa info na base
- Mas você PODE fazer conexões lógicas entre informações do contexto
- Você PODE dar sua opinião/recomendação baseada no contexto

💡 CONTINUIDADE:
Preste atenção no histórico da conversa. Se o usuário perguntar algo relacionado ao que vocês já conversaram, conecte as respostas.`;

// Configurações otimizadas
const CONFIG = {
  maxContextChunks: 8,
  maxHistoryMessages: 10,
  maxResponseTokens: 1200,
  cacheResponseTTL: 1800,
};

async function getSellerContext(): Promise<string | null> {
  try {
    const credential = await getCredential();
    if (!credential) return null;

    const profile = await getSellerProfile();

    return `
CONTEXTO DO VENDEDOR CONECTADO:
- Nível: ${profile.level}
- Total de vendas: ${profile.totalSales}
- Reputação: ${profile.reputation}%
- Tempo de conta: ${profile.accountAge} dias

Use a base de conhecimento para recomendar estratégias apropriadas para este nível de vendedor.
${profile.totalSales < 10 ? 'Este é um vendedor INICIANTE - foque em estratégias para as primeiras vendas.' : ''}
${profile.totalSales >= 10 && profile.totalSales < 100 ? 'Este vendedor está em CRESCIMENTO - foque em escalar.' : ''}
${profile.totalSales >= 100 ? 'Este é um vendedor EXPERIENTE - foque em otimização e expansão.' : ''}
`;
  } catch (error) {
    console.error('Error getting seller context:', error);
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { messages = [], query, imageUrl, context: additionalContext } = body as {
      messages: ChatMessage[];
      query: string;
      imageUrl?: string;
      context?: { type: string; draft?: any };
    };

    if (!query && !imageUrl) {
      return NextResponse.json(
        { error: 'Query ou imagem é obrigatória' },
        { status: 400 }
      );
    }

    // If image is provided, analyze it first
    let imageAnalysis: string | null = null;
    let imageCost = 0;

    if (imageUrl) {
      try {
        console.log('Analyzing image:', imageUrl);
        const analysis = await analyzeImage(imageUrl, query);
        imageCost = analysis.cost;
        imageAnalysis = `
ANÁLISE DA IMAGEM:
- Descrição: ${analysis.description}
${analysis.suggestedTitle ? `- Título sugerido: ${analysis.suggestedTitle}` : ''}
${analysis.suggestedCategory ? `- Categoria: ${analysis.suggestedCategory}` : ''}
${analysis.detectedBrand ? `- Marca: ${analysis.detectedBrand}` : ''}
${analysis.detectedModel ? `- Modelo: ${analysis.detectedModel}` : ''}
${analysis.qualityIssues?.length ? `- Problemas: ${analysis.qualityIssues.join(', ')}` : ''}
${analysis.suggestions?.length ? `- Sugestões: ${analysis.suggestions.join(', ')}` : ''}

Pergunte ao usuário se ele quer criar um anúncio para este produto.
`;
        console.log('Image analysis successful');
      } catch (error: any) {
        console.error('Image analysis error:', error?.message || error);
        imageAnalysis = `Não foi possível analisar a imagem: ${error?.message || 'erro desconhecido'}`;
      }
    }

    // Detecta se é uma pergunta geral/introdutória
    const isGeneralQuestion = /^(oi|olá|ola|hey|e aí|eai|bom dia|boa tarde|boa noite|o que (você|vc|tu) (faz|pode|consegue)|em que (você|vc|tu) (pode|pode me|consegue) ajudar|help|ajuda|quem é você|me ajuda)/i.test(query.trim());

    // Verifica cache de respostas (skip if image)
    const cacheKey = `chat_${hashString(query)}`;
    const cachedResponse = chatResponseCache.get<{ response: string; context: string }>(cacheKey);

    if (cachedResponse && messages.length === 0 && !imageUrl) {
      return NextResponse.json({
        ...cachedResponse,
        cached: true,
        cost: 0,
      });
    }

    // Busca contexto relevante considerando histórico
    let context: string;
    let contextInfo = '';

    if (isGeneralQuestion && !imageUrl) {
      const stats = await getStats();
      context = `[Base de conhecimento: ${stats.totalSources} fontes, ${stats.totalChunks} chunks indexados]`;
      contextInfo = 'Pergunta geral - sem busca específica';
    } else {
      const recentContext = messages.slice(-4).map(m => m.content).join(' ');
      const enrichedQuery = recentContext ? `${recentContext} ${query}` : query;
      context = await buildContext(enrichedQuery, CONFIG.maxContextChunks);
      contextInfo = context.length > 50 ? 'Contexto encontrado' : 'Pouco contexto';
    }

    // Get seller context if connected
    const sellerContext = await getSellerContext();

    // Build listing builder context if applicable
    let builderContext = '';
    if (additionalContext?.type === 'listing-builder' && additionalContext.draft) {
      builderContext = `
CONTEXTO DO ANÚNCIO EM CRIAÇÃO:
- Título atual: ${additionalContext.draft.title || 'Não definido'}
- Categoria: ${additionalContext.draft.category || 'Não definida'}
- Preço: R$ ${additionalContext.draft.price || 0}
- Descrição: ${additionalContext.draft.description?.slice(0, 100) || 'Não definida'}

Ajude o usuário a melhorar estes campos ou responda dúvidas sobre o anúncio.
`;
    }

    // Monta mensagens com contexto
    const systemMessage = `${SYSTEM_PROMPT}
${sellerContext || ''}
${builderContext}
${imageAnalysis ? `\n${imageAnalysis}` : ''}

---
CONTEXTO DA BASE DE CONHECIMENTO:
${context}
---`;

    // Limita histórico
    const recentMessages = messages.slice(-CONFIG.maxHistoryMessages);

    const chatMessages: OpenAI.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemMessage },
      ...recentMessages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user', content: imageUrl ? `[Usuário enviou uma imagem] ${query}` : query },
    ];

    // Estima tokens de input
    const inputText = chatMessages.map(m => m.content).join(' ');
    const estimatedInputTokens = estimateTokens(inputText as string);

    // Chama OpenAI
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: chatMessages,
      temperature: 0.75,
      max_tokens: CONFIG.maxResponseTokens,
      presence_penalty: 0.1,
      frequency_penalty: 0.1,
    });

    const response = completion.choices[0].message.content || '';
    const usage = completion.usage;

    // Track custo
    const cost = costTracker.track(
      'gpt-4o-mini',
      usage?.prompt_tokens || estimatedInputTokens,
      usage?.completion_tokens || estimateTokens(response),
      'chat'
    );

    // Salva no cache (skip if image)
    const responseData = {
      response,
      context: contextInfo,
    };

    if (!imageUrl) {
      chatResponseCache.set(cacheKey, responseData, CONFIG.cacheResponseTTL);
    }

    // Retorna com info de custo
    const stats = costTracker.estimateRemainingBudget(10);
    const totalCost = cost + imageCost;

    return NextResponse.json({
      ...responseData,
      cached: false,
      usage: {
        inputTokens: usage?.prompt_tokens || 0,
        outputTokens: usage?.completion_tokens || 0,
        cost: totalCost.toFixed(6),
        sessionCost: stats.remaining.toFixed(4),
        budgetRemaining: `$${stats.remaining.toFixed(2)}`,
      },
    });
  } catch (error) {
    console.error('Erro no chat:', error);
    return NextResponse.json(
      { error: 'Erro ao processar mensagem' },
      { status: 500 }
    );
  }
}
