import { ChunkingOptions } from '@/types';

interface ChunkResult {
  content: string;
  position: number;
  startChar: number;
  endChar: number;
  overlap: boolean;
}

const DEFAULT_OPTIONS: ChunkingOptions = {
  chunkSize: 1000,
  chunkOverlap: 200,
  minChunkSize: 100,
};

/**
 * Estima a quantidade de tokens em um texto
 * Aproximação: ~4 caracteres por token em português
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Divide texto em sentenças
 */
function splitIntoSentences(text: string): string[] {
  const sentenceRegex = /[^.!?]*[.!?]+/g;
  const matches = text.match(sentenceRegex);
  const sentences: string[] = matches ? [...matches] : [];

  // Pega texto restante que não termina em pontuação
  const lastMatch = sentences.join('');
  const remaining = text.slice(lastMatch.length).trim();
  if (remaining) {
    sentences.push(remaining);
  }

  return sentences.map(s => s.trim()).filter(s => s.length > 0);
}

/**
 * Divide texto em parágrafos
 */
function splitIntoParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(p => p.length > 0);
}

/**
 * Chunking semântico - tenta manter contexto
 * Prioriza: parágrafos > sentenças > tamanho fixo
 */
export function createChunks(
  text: string,
  options: Partial<ChunkingOptions> = {}
): ChunkResult[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const { chunkSize, chunkOverlap, minChunkSize } = opts;

  const chunks: ChunkResult[] = [];
  const paragraphs = splitIntoParagraphs(text);

  let currentChunk = '';
  let currentStart = 0;
  let position = 0;
  let charIndex = 0;

  for (const paragraph of paragraphs) {
    const paragraphTokens = estimateTokens(paragraph);
    const currentTokens = estimateTokens(currentChunk);

    // Se o parágrafo sozinho é maior que o chunk, divide por sentenças
    if (paragraphTokens > chunkSize) {
      // Salva chunk atual se existir
      if (currentChunk.length >= minChunkSize) {
        chunks.push({
          content: currentChunk.trim(),
          position: position++,
          startChar: currentStart,
          endChar: charIndex,
          overlap: false,
        });
      }

      // Divide parágrafo grande em sentenças
      const sentences = splitIntoSentences(paragraph);
      let sentenceChunk = '';
      let sentenceStart = charIndex;

      for (const sentence of sentences) {
        const sentenceTokens = estimateTokens(sentence);
        const chunkTokens = estimateTokens(sentenceChunk);

        if (chunkTokens + sentenceTokens > chunkSize && sentenceChunk.length >= minChunkSize) {
          chunks.push({
            content: sentenceChunk.trim(),
            position: position++,
            startChar: sentenceStart,
            endChar: charIndex,
            overlap: false,
          });

          // Overlap: pega parte do chunk anterior
          if (chunkOverlap > 0) {
            const overlapStart = Math.max(0, sentenceChunk.length - chunkOverlap * 4);
            sentenceChunk = sentenceChunk.slice(overlapStart) + ' ' + sentence;
            sentenceStart = charIndex - (sentenceChunk.length - sentence.length - 1);
          } else {
            sentenceChunk = sentence;
            sentenceStart = charIndex;
          }
        } else {
          sentenceChunk += (sentenceChunk ? ' ' : '') + sentence;
        }
        charIndex += sentence.length + 1;
      }

      // Restante do parágrafo
      if (sentenceChunk.length >= minChunkSize) {
        currentChunk = sentenceChunk;
        currentStart = sentenceStart;
      }
    } else if (currentTokens + paragraphTokens > chunkSize) {
      // Chunk atual + parágrafo excede limite
      if (currentChunk.length >= minChunkSize) {
        chunks.push({
          content: currentChunk.trim(),
          position: position++,
          startChar: currentStart,
          endChar: charIndex,
          overlap: false,
        });
      }

      // Overlap
      if (chunkOverlap > 0 && currentChunk.length > 0) {
        const overlapStart = Math.max(0, currentChunk.length - chunkOverlap * 4);
        const overlapText = currentChunk.slice(overlapStart);
        currentChunk = overlapText + '\n\n' + paragraph;
        currentStart = charIndex - overlapText.length;

        // Marca próximo chunk como tendo overlap
        chunks[chunks.length - 1] && (chunks[chunks.length - 1].overlap = true);
      } else {
        currentChunk = paragraph;
        currentStart = charIndex;
      }

      charIndex += paragraph.length + 2;
    } else {
      // Adiciona parágrafo ao chunk atual
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
      charIndex += paragraph.length + 2;
    }
  }

  // Último chunk
  if (currentChunk.length >= minChunkSize) {
    chunks.push({
      content: currentChunk.trim(),
      position: position,
      startChar: currentStart,
      endChar: charIndex,
      overlap: false,
    });
  }

  return chunks;
}

/**
 * Limpa e normaliza texto antes do chunking
 */
export function preprocessText(text: string): string {
  return text
    // Remove múltiplos espaços
    .replace(/[ \t]+/g, ' ')
    // Normaliza quebras de linha
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    // Remove caracteres especiais problemáticos
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
}
