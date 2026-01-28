import OpenAI from 'openai';
import { queryEmbeddingCache, hashString } from '@/lib/cache';
import { costTracker } from '@/lib/costs';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;

export interface EmbeddingResult {
  embedding: number[];
  tokens: number;
  cached?: boolean;
}

/**
 * Gera embedding para um texto usando OpenAI
 * Com cache para economizar chamadas repetidas
 */
export async function generateEmbedding(
  text: string,
  useCache: boolean = true
): Promise<EmbeddingResult> {
  const cacheKey = `emb_${hashString(text)}`;

  // Verifica cache primeiro
  if (useCache) {
    const cached = queryEmbeddingCache.get<EmbeddingResult>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
  }

  const response = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  });

  const tokens = response.usage.total_tokens;

  // Track custo
  costTracker.track('text-embedding-3-small', tokens, 0, 'embedding');

  const result: EmbeddingResult = {
    embedding: response.data[0].embedding,
    tokens,
  };

  // Salva no cache (1 hora)
  if (useCache) {
    queryEmbeddingCache.set(cacheKey, result, 3600);
  }

  return result;
}

/**
 * Gera embeddings em batch para múltiplos textos
 * Batch é mais eficiente que chamadas individuais
 */
export async function generateEmbeddings(texts: string[]): Promise<EmbeddingResult[]> {
  if (texts.length === 0) return [];

  // OpenAI aceita até 2048 inputs por request
  // Usando batch menor pra reduzir risco de timeout
  const batchSize = 50;
  const results: EmbeddingResult[] = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);

    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch,
    });

    const totalTokens = response.usage.total_tokens;
    const tokensPerText = Math.floor(totalTokens / batch.length);

    // Track custo
    costTracker.track('text-embedding-3-small', totalTokens, 0, 'embedding_batch');

    for (const data of response.data) {
      results.push({
        embedding: data.embedding,
        tokens: tokensPerText,
      });
    }
  }

  return results;
}

/**
 * Calcula similaridade de cosseno entre dois vetores
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error('Vetores devem ter o mesmo tamanho');
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const magnitude = Math.sqrt(normA) * Math.sqrt(normB);

  if (magnitude === 0) return 0;

  return dotProduct / magnitude;
}

export { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS };
