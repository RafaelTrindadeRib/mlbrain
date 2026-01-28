import mongoose, { Schema, Model } from 'mongoose';
import mongoosePaginate from 'mongoose-paginate-v2';
import { ISource, SourceType } from '@/types';

export interface SourceDocument extends ISource, mongoose.Document {
  _id: mongoose.Types.ObjectId;
}

interface SourceModel extends Model<SourceDocument> {
  paginate: typeof mongoosePaginate;
}

const SourceSchema = new Schema<SourceDocument>(
  {
    type: {
      type: String,
      enum: ['text', 'webpage', 'video'] as SourceType[],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      trim: true,
    },
    originalContent: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'error'],
      default: 'pending',
    },
    errorMessage: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

SourceSchema.index({ type: 1 });
SourceSchema.index({ status: 1 });
SourceSchema.index({ createdAt: -1 });

SourceSchema.plugin(mongoosePaginate);

export const Source: SourceModel =
  (mongoose.models.Source as SourceModel) ||
  mongoose.model<SourceDocument, SourceModel>('Source', SourceSchema);
