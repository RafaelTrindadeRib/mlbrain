import mongoose, { Schema, Model } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';
import { IChunk } from '@/types';

export interface ChunkDocument extends IChunk, mongoose.Document {
  _id: mongoose.Types.ObjectId;
}

interface ChunkModel extends Model<ChunkDocument> {
  paginate: typeof mongoosePaginate;
}

const ChunkSchema = new Schema<ChunkDocument>(
  {
    sourceId: {
      type: Schema.Types.ObjectId,
      ref: 'Source',
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    position: {
      type: Number,
      required: true,
    },
    tokenCount: {
      type: Number,
      required: true,
    },
    metadata: {
      startChar: { type: Number, required: true },
      endChar: { type: Number, required: true },
      overlap: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
  }
);

ChunkSchema.index({ sourceId: 1, position: 1 });

ChunkSchema.plugin(mongoosePaginate);

export const Chunk: ChunkModel =
  (mongoose.models.Chunk as ChunkModel) ||
  mongoose.model<ChunkDocument, ChunkModel>('Chunk', ChunkSchema);
