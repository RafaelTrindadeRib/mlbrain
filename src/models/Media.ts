import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type MediaType = 'image' | 'audio' | 'video' | 'document';

export interface IMediaAnalysis {
  type: 'vision' | 'transcription' | 'none';
  result?: string;
  cost?: number;
  processedAt?: Date;
}

export interface IMedia {
  chatSessionId?: Types.ObjectId;
  listingId?: Types.ObjectId;
  type: MediaType;
  filename: string;
  mimeType: string;
  size: number;
  s3Key: string;
  s3Url: string;
  analysis?: IMediaAnalysis;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaDocument extends Document, IMedia {}

const MediaAnalysisSchema = new Schema<IMediaAnalysis>({
  type: { type: String, enum: ['vision', 'transcription', 'none'], default: 'none' },
  result: { type: String },
  cost: { type: Number },
  processedAt: { type: Date },
}, { _id: false });

const MediaSchema = new Schema<MediaDocument>({
  chatSessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession' },
  listingId: { type: Schema.Types.ObjectId, ref: 'Listing' },
  type: {
    type: String,
    enum: ['image', 'audio', 'video', 'document'],
    required: true
  },
  filename: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  s3Key: { type: String, required: true },
  s3Url: { type: String, required: true },
  analysis: MediaAnalysisSchema,
  metadata: { type: Schema.Types.Mixed },
}, {
  timestamps: true,
});

// Indexes
MediaSchema.index({ chatSessionId: 1 });
MediaSchema.index({ listingId: 1 });
MediaSchema.index({ type: 1 });
MediaSchema.index({ createdAt: -1 });

export const Media: Model<MediaDocument> =
  mongoose.models.Media || mongoose.model<MediaDocument>('Media', MediaSchema);
