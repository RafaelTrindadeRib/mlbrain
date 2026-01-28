import { Types } from 'mongoose';

export type SourceType = 'text' | 'webpage' | 'video';

export interface ISource {
  _id: Types.ObjectId;
  type: SourceType;
  title: string;
  url?: string;
  originalContent: string;
  metadata: Record<string, unknown>;
  status: 'pending' | 'processing' | 'completed' | 'error';
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IChunk {
  _id: Types.ObjectId;
  sourceId: Types.ObjectId;
  content: string;
  embedding: number[];
  position: number;
  tokenCount: number;
  metadata: {
    startChar: number;
    endChar: number;
    overlap: boolean;
  };
  createdAt: Date;
}

export interface ChunkingOptions {
  chunkSize: number;
  chunkOverlap: number;
  minChunkSize: number;
}

export interface SearchResult {
  chunk: IChunk;
  score: number;
  source: ISource;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}
