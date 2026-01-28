/**
 * Single Chat Session API
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  getSession,
  deleteSession,
  updateSessionTitle,
  addMessage,
  getSessionMessages,
} from '@/services/chatSession';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const messagesOnly = searchParams.get('messages') === 'true';
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    if (messagesOnly) {
      const result = await getSessionMessages(id, { limit, offset });
      return NextResponse.json(result);
    }

    const session = await getSession(id);

    if (!session) {
      return NextResponse.json(
        { error: 'Sessão não encontrada' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      id: session._id.toString(),
      type: session.type,
      title: session.title,
      listingId: session.listingId?.toString(),
      messages: session.messages,
      metadata: session.metadata,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    });
  } catch (error: any) {
    console.error('Error fetching session:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar sessão' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Update title
    if (body.title) {
      const session = await updateSessionTitle(id, body.title);

      if (!session) {
        return NextResponse.json(
          { error: 'Sessão não encontrada' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        id: session._id.toString(),
        title: session.title,
      });
    }

    // Add message
    if (body.message) {
      const session = await addMessage(id, body.message);

      if (!session) {
        return NextResponse.json(
          { error: 'Sessão não encontrada' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        id: session._id.toString(),
        messageCount: session.messages.length,
        lastMessage: session.messages[session.messages.length - 1],
      });
    }

    return NextResponse.json(
      { error: 'Nenhuma operação especificada' },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('Error updating session:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar sessão' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await deleteSession(id);

    if (!success) {
      return NextResponse.json(
        { error: 'Sessão não encontrada' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting session:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao deletar sessão' },
      { status: 500 }
    );
  }
}
