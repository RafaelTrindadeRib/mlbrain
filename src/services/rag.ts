import { Chunk, ChunkDocument } from '@/models/Chunk';
import { Source, SourceDocument } from '@/models/Source';
import { createChunks, preprocessText, estimateTokens } from './chunking';
import { generateEmbedding, generateEmbeddings, cosineSimilarity } from './embedding';
import { scrapeWebpage, isValidUrl } from './scraper';
import { SearchResult, SourceType, ISource, IChunk } from '@/types';
import connectDB from '@/lib/mongodb';

interface ProcessOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

/**
 * Processa uma nova fonte (texto ou webpage)
 */
export async function processSource(
  type: SourceType,
  input: string,
  title?: string,
  options: ProcessOptions = {}
): Promise<SourceDocument> {
  await connectDB();

  let content: string;
  let url: string | undefined;
  let finalTitle: string;

  // Extrai conteúdo baseado no tipo
  if (type === 'webpage') {
    if (!isValidUrl(input)) {
      throw new Error('URL inválida');
    }

    const scraped = await scrapeWebpage(input);
    content = scraped.content;
    url = scraped.url;
    finalTitle = title || scraped.title;
  } else {
    content = input;
    finalTitle = title || `Texto ${new Date().toLocaleDateString('pt-BR')}`;
  }

  // Cria o documento fonte
  const source = await Source.create({
    type,
    title: finalTitle,
    url,
    originalContent: content,
    status: 'processing',
    metadata: {
      originalLength: content.length,
      processedAt: new Date(),
    },
  });

  try {
    // Preprocessa e cria chunks (menores = mais barato)
    const cleanContent = preprocessText(content);
    const chunks = createChunks(cleanContent, {
      chunkSize: options.chunkSize || 500,    // Reduzido pra economizar
      chunkOverlap: options.chunkOverlap || 75, // Menos overlap
    });

    if (chunks.length === 0) {
      throw new Error('Nenhum chunk gerado - conteúdo muito curto');
    }

    // Gera embeddings em batch
    const chunkTexts = chunks.map(c => c.content);
    const embeddings = await generateEmbeddings(chunkTexts);

    // Salva chunks no banco
    const chunkDocs = chunks.map((chunk, i) => ({
      sourceId: source._id,
      content: chunk.content,
      embedding: embeddings[i].embedding,
      position: chunk.position,
      tokenCount: estimateTokens(chunk.content),
      metadata: {
        startChar: chunk.startChar,
        endChar: chunk.endChar,
        overlap: chunk.overlap,
      },
    }));

    await Chunk.insertMany(chunkDocs);

    // Atualiza status da fonte
    source.status = 'completed';
    source.metadata = {
      ...source.metadata,
      chunksCount: chunks.length,
      totalTokens: embeddings.reduce((acc, e) => acc + e.tokens, 0),
    };
    await source.save();

    return source;
  } catch (error) {
    source.status = 'error';
    source.errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';
    await source.save();
    throw error;
  }
}

/**
 * Busca chunks similares a uma query
 */
export async function searchSimilar(
  query: string,
  options: { limit?: number; threshold?: number } = {}
): Promise<SearchResult[]> {
  await connectDB();

  const { limit = 5, threshold = 0.7 } = options;

  // Gera embedding da query
  const { embedding: queryEmbedding } = await generateEmbedding(query);

  // Busca todos os chunks (para projetos pequenos isso funciona)
  // Para escalar, usar Atlas Vector Search
  const chunks = await Chunk.find({}).lean();

  // Calcula similaridade
  const results: { chunk: ChunkDocument; score: number }[] = [];

  for (const chunk of chunks) {
    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (score >= threshold) {
      results.push({ chunk: chunk as unknown as ChunkDocument, score });
    }
  }

  // Ordena por similaridade
  results.sort((a, b) => b.score - a.score);

  // Pega os top K
  const topResults = results.slice(0, limit);

  // Busca as fontes
  const sourceIds = [...new Set(topResults.map(r => r.chunk.sourceId.toString()))];
  const sources = await Source.find({ _id: { $in: sourceIds } }).lean();
  const sourceMap = new Map(sources.map(s => [s._id.toString(), s]));

  return topResults.map(r => ({
    chunk: r.chunk as unknown as IChunk,
    score: r.score,
    source: sourceMap.get(r.chunk.sourceId.toString()) as unknown as ISource,
  }));
}

/**
 * Gera contexto para o LLM baseado na query
 * Busca chunks adjacentes pra dar contexto mais completo
 * Conecta informações de diferentes fontes quando relevante
 */
export async function buildContext(query: string, limit = 8): Promise<string> {
  // Threshold mais baixo pra pegar mais conteúdo relacionado
  const results = await searchSimilar(query, { limit, threshold: 0.45 });

  if (results.length === 0) {
    return 'Nenhuma informação específica encontrada na base de conhecimento.';
  }

  // Agrupa resultados por fonte pra contexto mais coeso
  const bySource = new Map<string, { source: ISource; chunks: IChunk[]; scores: number[] }>();

  for (const r of results) {
    const sourceId = r.source._id.toString();
    if (!bySource.has(sourceId)) {
      bySource.set(sourceId, { source: r.source, chunks: [], scores: [] });
    }
    bySource.get(sourceId)!.chunks.push(r.chunk);
    bySource.get(sourceId)!.scores.push(r.score);
  }

  // Para cada fonte, busca chunks adjacentes pra contexto mais completo
  const contextParts: string[] = [];

  for (const [sourceId, data] of bySource) {
    // Pega posições dos chunks encontrados
    const positions = data.chunks.map(c => c.position);
    const minPos = Math.max(0, Math.min(...positions) - 2); // Pega 2 antes
    const maxPos = Math.max(...positions) + 2; // Pega 2 depois

    // Busca chunks adjacentes da mesma fonte
    const adjacentChunks = await Chunk.find({
      sourceId,
      position: { $gte: minPos, $lte: maxPos },
    }).sort({ position: 1 }).lean();

    // Combina o conteúdo mantendo ordem
    const combinedContent = adjacentChunks
      .map(c => c.content)
      .join('\n\n');

    // Limite maior por fonte pra ter mais contexto
    const maxSourceChars = 2500;
    const content = combinedContent.length > maxSourceChars
      ? combinedContent.slice(0, maxSourceChars) + '...'
      : combinedContent;

    const avgScore = (data.scores.reduce((a, b) => a + b, 0) / data.scores.length * 100).toFixed(0);

    // Verifica se a fonte é um vídeo do YouTube
    const sourceUrl = data.source.url || '';
    const isYouTube = sourceUrl.includes('youtube.com') || sourceUrl.includes('youtu.be');
    const videoInfo = isYouTube ? `\n🎥 Vídeo: ${sourceUrl}` : '';

    contextParts.push(`📄 **${data.source.title}** (relevância: ${avgScore}%)${videoInfo}\n\n${content}`);
  }

  // Adiciona instrução pra IA conectar os conteúdos
  const intro = contextParts.length > 1
    ? `[${contextParts.length} fontes encontradas - conecte as informações quando fizerem sentido juntas]\n\n`
    : '';

  return intro + contextParts.join('\n\n---\n\n');
}

/**
 * Deleta uma fonte e seus chunks
 */
export async function deleteSource(sourceId: string): Promise<void> {
  await connectDB();

  await Chunk.deleteMany({ sourceId });
  await Source.findByIdAndDelete(sourceId);
}

/**
 * Estatísticas da base de conhecimento
 */
export async function getStats(): Promise<{
  totalSources: number;
  totalChunks: number;
  byType: Record<string, number>;
}> {
  await connectDB();

  const [totalSources, totalChunks, typeAgg] = await Promise.all([
    Source.countDocuments(),
    Chunk.countDocuments(),
    Source.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]),
  ]);

  const byType: Record<string, number> = {};
  for (const t of typeAgg) {
    byType[t._id] = t.count;
  }

  return { totalSources, totalChunks, byType };
}
