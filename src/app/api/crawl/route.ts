import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { Source } from '@/models/Source';
import { Chunk } from '@/models/Chunk';
import { createChunks, preprocessText, estimateTokens } from '@/services/chunking';
import { generateEmbeddings } from '@/services/embedding';
import {
  detectUrlType,
  crawlMLCourse,
  extractMLLessonContent,
  extractMLCourseStructure,
} from '@/services/crawler';
import { scrapeWebpage } from '@/services/scraper';

export const maxDuration = 60; // Permite até 60s de execução

interface ProcessedLesson {
  title: string;
  url: string;
  status: 'success' | 'error' | 'duplicate';
  chunksCreated?: number;
  error?: string;
  youtubeUrl?: string;
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();

    const body = await request.json();
    const { url } = body;

    if (!url) {
      return NextResponse.json({ error: 'URL é obrigatória' }, { status: 400 });
    }

    const urlType = detectUrlType(url);
    const results: ProcessedLesson[] = [];

    if (urlType.type === 'ml-course') {
      // É um curso do ML - crawl todas as aulas
      const structure = await extractMLCourseStructure(url);

      // Retorna a estrutura primeiro para o frontend mostrar
      const allLessons = structure.modules.flatMap(m => m.lessons);

      // Processa cada aula
      for (const lesson of allLessons) {
        try {
          // Verifica se já existe (duplicata)
          const cleanUrl = lesson.url.split('?')[0];
          const existing = await Source.findOne({
            $or: [
              { url: lesson.url },
              { url: { $regex: cleanUrl } },
            ],
          });

          if (existing) {
            results.push({
              title: lesson.title,
              url: lesson.url,
              status: 'duplicate',
            });
            continue;
          }

          // Extrai conteúdo
          const content = await extractMLLessonContent(lesson.url);

          if (!content.content || content.content.length < 50) {
            results.push({
              title: lesson.title,
              url: lesson.url,
              status: 'error',
              error: 'Conteúdo muito curto',
            });
            continue;
          }

          // Processa e salva
          const saved = await processAndSave({
            type: 'webpage',
            title: content.title || lesson.title,
            url: lesson.url,
            content: content.content,
            metadata: {
              courseTitle: structure.title,
              courseUrl: structure.url,
              lessonOrder: allLessons.indexOf(lesson) + 1,
              youtubeUrl: content.youtubeUrl,
              youtubeId: content.youtubeId,
            },
          });

          results.push({
            title: content.title || lesson.title,
            url: lesson.url,
            status: 'success',
            chunksCreated: saved.chunksCount,
            youtubeUrl: content.youtubeUrl,
          });

          // Delay entre processamentos
          await new Promise(r => setTimeout(r, 300));

        } catch (error) {
          results.push({
            title: lesson.title,
            url: lesson.url,
            status: 'error',
            error: error instanceof Error ? error.message : 'Erro desconhecido',
          });
        }
      }

      return NextResponse.json({
        type: 'course',
        courseTitle: structure.title,
        totalLessons: allLessons.length,
        processed: results,
        summary: {
          success: results.filter(r => r.status === 'success').length,
          duplicates: results.filter(r => r.status === 'duplicate').length,
          errors: results.filter(r => r.status === 'error').length,
        },
      });

    } else {
      // Página única
      // Verifica duplicata
      const existing = await Source.findOne({ url: { $regex: url.split('?')[0] } });

      if (existing) {
        return NextResponse.json({
          type: 'single',
          processed: [{
            title: existing.title,
            url: url,
            status: 'duplicate',
          }],
          summary: { success: 0, duplicates: 1, errors: 0 },
        });
      }

      // Extrai conteúdo
      let content: { title: string; content: string };

      if (urlType.type === 'ml-lesson') {
        const lesson = await extractMLLessonContent(url);
        content = { title: lesson.title, content: lesson.content };
      } else {
        const scraped = await scrapeWebpage(url);
        content = { title: scraped.title, content: scraped.content };
      }

      // Processa e salva
      const saved = await processAndSave({
        type: 'webpage',
        title: content.title,
        url: url,
        content: content.content,
      });

      return NextResponse.json({
        type: 'single',
        processed: [{
          title: content.title,
          url: url,
          status: 'success',
          chunksCreated: saved.chunksCount,
        }],
        summary: { success: 1, duplicates: 0, errors: 0 },
      });
    }

  } catch (error) {
    console.error('Erro no crawl:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao processar' },
      { status: 500 }
    );
  }
}

/**
 * Processa e salva conteúdo na base
 */
async function processAndSave(data: {
  type: 'text' | 'webpage';
  title: string;
  url?: string;
  content: string;
  metadata?: Record<string, unknown>;
}): Promise<{ sourceId: string; chunksCount: number }> {
  // Cria o documento fonte
  const source = await Source.create({
    type: data.type,
    title: data.title,
    url: data.url,
    originalContent: data.content,
    status: 'processing',
    metadata: {
      originalLength: data.content.length,
      processedAt: new Date(),
      ...data.metadata,
    },
  });

  try {
    // Preprocessa e cria chunks
    const cleanContent = preprocessText(data.content);
    const chunks = createChunks(cleanContent, {
      chunkSize: 500,
      chunkOverlap: 75,
    });

    if (chunks.length === 0) {
      throw new Error('Nenhum chunk gerado');
    }

    // Gera embeddings
    const chunkTexts = chunks.map(c => c.content);
    const embeddings = await generateEmbeddings(chunkTexts);

    // Salva chunks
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

    // Atualiza status
    source.status = 'completed';
    source.metadata = {
      ...source.metadata,
      chunksCount: chunks.length,
      totalTokens: embeddings.reduce((acc, e) => acc + e.tokens, 0),
    };
    await source.save();

    return {
      sourceId: source._id.toString(),
      chunksCount: chunks.length,
    };

  } catch (error) {
    source.status = 'error';
    source.errorMessage = error instanceof Error ? error.message : 'Erro';
    await source.save();
    throw error;
  }
}

/**
 * GET - Pré-visualiza estrutura do curso antes de processar
 */
export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl.searchParams.get('url');

    if (!url) {
      return NextResponse.json({ error: 'URL é obrigatória' }, { status: 400 });
    }

    const urlType = detectUrlType(url);

    if (urlType.type === 'ml-course') {
      const structure = await extractMLCourseStructure(url);
      return NextResponse.json({
        type: 'course',
        ...structure,
        canCrawl: true,
      });
    }

    return NextResponse.json({
      type: urlType.type,
      url,
      canCrawl: false,
    });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro' },
      { status: 500 }
    );
  }
}
