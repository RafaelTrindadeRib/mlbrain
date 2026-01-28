import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import { Source } from '@/models/Source';
import { processSource, deleteSource, getStats } from '@/services/rag';
import { SourceType } from '@/types';

export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const searchParams = request.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const type = searchParams.get('type') as SourceType | null;

    const query = type ? { type } : {};

    const sources = await Source.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const total = await Source.countDocuments(query);
    const stats = await getStats();

    return NextResponse.json({
      sources,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      stats,
    });
  } catch (error) {
    console.error('Erro ao buscar sources:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar fontes' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, content, title, url, options } = body;

    if (!type || (!content && !url)) {
      return NextResponse.json(
        { error: 'Tipo e conteúdo/url são obrigatórios' },
        { status: 400 }
      );
    }

    const input = type === 'webpage' ? url : content;

    const source = await processSource(type, input, title, options);

    return NextResponse.json({ source }, { status: 201 });
  } catch (error) {
    console.error('Erro ao criar source:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao processar fonte' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'ID é obrigatório' },
        { status: 400 }
      );
    }

    await deleteSource(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Erro ao deletar source:', error);
    return NextResponse.json(
      { error: 'Erro ao deletar fonte' },
      { status: 500 }
    );
  }
}
