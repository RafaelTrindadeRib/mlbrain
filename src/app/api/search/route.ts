import { NextRequest, NextResponse } from 'next/server';
import { searchSimilar } from '@/services/rag';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, limit = 5, threshold = 0.65 } = body;

    if (!query) {
      return NextResponse.json(
        { error: 'Query é obrigatória' },
        { status: 400 }
      );
    }

    const results = await searchSimilar(query, { limit, threshold });

    return NextResponse.json({
      results: results.map(r => ({
        content: r.chunk.content,
        score: r.score,
        source: {
          id: r.source._id,
          title: r.source.title,
          type: r.source.type,
          url: r.source.url,
        },
      })),
    });
  } catch (error) {
    console.error('Erro na busca:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar' },
      { status: 500 }
    );
  }
}
