/**
 * Chat Sessions API
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  createSession,
  listSessions,
  searchSessions,
  getRecentSessions,
} from '@/services/chatSession';
import { SessionType } from '@/models/ChatSession';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type') as SessionType | null;
    const listingId = searchParams.get('listingId');
    const search = searchParams.get('search');
    const recent = searchParams.get('recent') === 'true';
    const limit = parseInt(searchParams.get('limit') || '20');
    const offset = parseInt(searchParams.get('offset') || '0');

    // Search mode
    if (search) {
      const sessions = await searchSessions(search, { limit });
      return NextResponse.json({ sessions });
    }

    // Recent sessions mode
    if (recent) {
      const sessions = await getRecentSessions(limit);
      return NextResponse.json({ sessions });
    }

    // List mode
    const { sessions, total } = await listSessions({
      type: type || undefined,
      listingId: listingId || undefined,
      limit,
      offset,
    });

    return NextResponse.json({
      sessions,
      total,
      limit,
      offset,
    });
  } catch (error: any) {
    console.error('Error listing sessions:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao listar sessões' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { listingId, type, title, metadata } = body;

    const session = await createSession({
      listingId,
      type,
      title,
      metadata,
    });

    return NextResponse.json({
      id: session._id.toString(),
      type: session.type,
      title: session.title,
      createdAt: session.createdAt,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating session:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao criar sessão' },
      { status: 500 }
    );
  }
}
