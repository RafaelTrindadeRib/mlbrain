import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type SessionType = 'general' | 'listing' | 'competitor' | 'listing-builder';

export interface IChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  mediaUrls?: string[];
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export interface IChatSession {
  listingId?: Types.ObjectId;
  type: SessionType;
  title: string;
  messages: IChatMessage[];
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatSessionDocument extends Document, IChatSession {}

const ChatMessageSchema = new Schema<IChatMessage>({
  role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
  content: { type: String, required: true },
  mediaUrls: [{ type: String }],
  timestamp: { type: Date, default: Date.now },
  metadata: { type: Schema.Types.Mixed },
}, { _id: false });

const ChatSessionSchema = new Schema<ChatSessionDocument>({
  listingId: { type: Schema.Types.ObjectId, ref: 'Listing' },
  type: {
    type: String,
    enum: ['general', 'listing', 'competitor', 'listing-builder'],
    default: 'general'
  },
  title: { type: String, required: true },
  messages: [ChatMessageSchema],
  metadata: { type: Schema.Types.Mixed },
}, {
  timestamps: true,
});

// Indexes
ChatSessionSchema.index({ listingId: 1 });
ChatSessionSchema.index({ type: 1 });
ChatSessionSchema.index({ createdAt: -1 });

export const ChatSession: Model<ChatSessionDocument> =
  mongoose.models.ChatSession || mongoose.model<ChatSessionDocument>('ChatSession', ChatSessionSchema);
