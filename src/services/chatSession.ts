/**
 * Chat Session Management Service
 */
import { ChatSession, ChatSessionDocument, IChatMessage, SessionType } from '@/models/ChatSession';
import { Types } from 'mongoose';
import connectDB from '@/lib/mongodb';

export interface CreateSessionOptions {
  listingId?: string;
  type?: SessionType;
  title?: string;
  metadata?: Record<string, unknown>;
}

export interface SessionSummary {
  id: string;
  type: SessionType;
  title: string;
  messageCount: number;
  lastMessage?: string;
  lastMessageAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Create a new chat session
 */
export async function createSession(options: CreateSessionOptions = {}): Promise<ChatSessionDocument> {
  await connectDB();

  const session = new ChatSession({
    listingId: options.listingId ? new Types.ObjectId(options.listingId) : undefined,
    type: options.type || 'general',
    title: options.title || generateSessionTitle(options.type),
    messages: [],
    metadata: options.metadata,
  });

  await session.save();
  return session;
}

/**
 * Get a session by ID
 */
export async function getSession(sessionId: string): Promise<ChatSessionDocument | null> {
  await connectDB();
  return ChatSession.findById(sessionId);
}

/**
 * Get session by listing ID
 */
export async function getSessionByListing(listingId: string): Promise<ChatSessionDocument | null> {
  await connectDB();
  return ChatSession.findOne({ listingId: new Types.ObjectId(listingId) });
}

/**
 * Add a message to a session
 */
export async function addMessage(
  sessionId: string,
  message: Omit<IChatMessage, 'timestamp'>
): Promise<ChatSessionDocument | null> {
  await connectDB();

  const session = await ChatSession.findByIdAndUpdate(
    sessionId,
    {
      $push: {
        messages: {
          ...message,
          timestamp: new Date(),
        },
      },
    },
    { new: true }
  );

  return session;
}

/**
 * Add multiple messages at once
 */
export async function addMessages(
  sessionId: string,
  messages: Array<Omit<IChatMessage, 'timestamp'>>
): Promise<ChatSessionDocument | null> {
  await connectDB();

  const timestampedMessages = messages.map(msg => ({
    ...msg,
    timestamp: new Date(),
  }));

  const session = await ChatSession.findByIdAndUpdate(
    sessionId,
    {
      $push: {
        messages: { $each: timestampedMessages },
      },
    },
    { new: true }
  );

  return session;
}

/**
 * List all sessions with pagination
 */
export async function listSessions(options: {
  type?: SessionType;
  listingId?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  sessions: SessionSummary[];
  total: number;
}> {
  await connectDB();

  const query: any = {};

  if (options.type) {
    query.type = options.type;
  }

  if (options.listingId) {
    query.listingId = new Types.ObjectId(options.listingId);
  }

  const [sessions, total] = await Promise.all([
    ChatSession.find(query)
      .sort({ updatedAt: -1 })
      .skip(options.offset || 0)
      .limit(options.limit || 20)
      .lean(),
    ChatSession.countDocuments(query),
  ]);

  const summaries: SessionSummary[] = sessions.map(session => {
    const lastMessage = session.messages[session.messages.length - 1];

    return {
      id: session._id.toString(),
      type: session.type,
      title: session.title,
      messageCount: session.messages.length,
      lastMessage: lastMessage?.content?.slice(0, 100),
      lastMessageAt: lastMessage?.timestamp,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  });

  return { sessions: summaries, total };
}

/**
 * Delete a session
 */
export async function deleteSession(sessionId: string): Promise<boolean> {
  await connectDB();
  const result = await ChatSession.findByIdAndDelete(sessionId);
  return !!result;
}

/**
 * Update session title
 */
export async function updateSessionTitle(
  sessionId: string,
  title: string
): Promise<ChatSessionDocument | null> {
  await connectDB();
  return ChatSession.findByIdAndUpdate(
    sessionId,
    { title },
    { new: true }
  );
}

/**
 * Get recent sessions for quick access
 */
export async function getRecentSessions(limit: number = 5): Promise<SessionSummary[]> {
  const { sessions } = await listSessions({ limit });
  return sessions;
}

/**
 * Get session messages (paginated for long conversations)
 */
export async function getSessionMessages(
  sessionId: string,
  options: { limit?: number; offset?: number } = {}
): Promise<{
  messages: IChatMessage[];
  total: number;
  hasMore: boolean;
}> {
  await connectDB();

  const session = await ChatSession.findById(sessionId);

  if (!session) {
    return { messages: [], total: 0, hasMore: false };
  }

  const total = session.messages.length;
  const offset = options.offset || 0;
  const limit = options.limit || 50;

  // Get messages in reverse order (most recent first) then reverse back
  const start = Math.max(0, total - offset - limit);
  const end = total - offset;
  const messages = session.messages.slice(start, end);

  return {
    messages,
    total,
    hasMore: start > 0,
  };
}

/**
 * Search sessions by content
 */
export async function searchSessions(
  query: string,
  options: { limit?: number } = {}
): Promise<SessionSummary[]> {
  await connectDB();

  const sessions = await ChatSession.find({
    $or: [
      { title: { $regex: query, $options: 'i' } },
      { 'messages.content': { $regex: query, $options: 'i' } },
    ],
  })
    .sort({ updatedAt: -1 })
    .limit(options.limit || 10)
    .lean();

  return sessions.map(session => ({
    id: session._id.toString(),
    type: session.type,
    title: session.title,
    messageCount: session.messages.length,
    lastMessage: session.messages[session.messages.length - 1]?.content?.slice(0, 100),
    lastMessageAt: session.messages[session.messages.length - 1]?.timestamp,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  }));
}

/**
 * Clone a session (for branching conversations)
 */
export async function cloneSession(
  sessionId: string,
  newTitle?: string
): Promise<ChatSessionDocument | null> {
  await connectDB();

  const original = await ChatSession.findById(sessionId);

  if (!original) {
    return null;
  }

  const clone = new ChatSession({
    listingId: original.listingId,
    type: original.type,
    title: newTitle || `${original.title} (cópia)`,
    messages: [...original.messages],
    metadata: { ...original.metadata, clonedFrom: sessionId },
  });

  await clone.save();
  return clone;
}

// Helper functions

function generateSessionTitle(type?: SessionType): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  switch (type) {
    case 'listing':
      return `Anúncio - ${dateStr}`;
    case 'competitor':
      return `Análise - ${dateStr}`;
    case 'listing-builder':
      return `Novo Anúncio - ${dateStr}`;
    default:
      return `Conversa ${dateStr} ${timeStr}`;
  }
}
