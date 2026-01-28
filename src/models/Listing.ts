import mongoose, { Schema, Document, Model, Types } from 'mongoose';

export type ListingStatus = 'active' | 'paused' | 'closed' | 'under_review' | 'draft';
export type ListingCondition = 'new' | 'used' | 'refurbished';

export interface IListingMetrics {
  visits: number;
  sales: number;
  conversion: number;
  questions: number;
  answeredQuestions: number;
  averageResponseTime?: number;
}

export interface IListingVariation {
  id?: string;
  attributeCombinations: Array<{
    id: string;
    valueId?: string;
    valueName: string;
  }>;
  price: number;
  availableQuantity: number;
  pictureIds: string[];
  attributes?: Array<{
    id: string;
    valueName: string;
  }>;
}

export interface IListingShipping {
  mode: 'me2' | 'custom' | 'not_specified';
  localPickUp: boolean;
  freeShipping: boolean;
  dimensions?: {
    height: number;
    width: number;
    length: number;
    weight: number;
  };
}

export interface IListing {
  mlId: string;
  title: string;
  price: number;
  currencyId: string;
  availableQuantity: number;
  soldQuantity: number;
  status: ListingStatus;
  condition: ListingCondition;
  categoryId: string;
  categoryName?: string;
  thumbnail: string;
  pictures: string[];
  permalink: string;
  description?: string;
  attributes?: Array<{
    id: string;
    name: string;
    valueName: string;
  }>;
  variations?: IListingVariation[];
  shipping?: IListingShipping;
  metrics: IListingMetrics;
  healthScore?: number;
  healthIssues?: Array<{
    type: 'critical' | 'warning' | 'tip';
    field: string;
    message: string;
    howToFix: string;
  }>;
  chatSessionId?: Types.ObjectId;
  lastSyncAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingDocument extends Document, IListing {}

const ListingMetricsSchema = new Schema<IListingMetrics>({
  visits: { type: Number, default: 0 },
  sales: { type: Number, default: 0 },
  conversion: { type: Number, default: 0 },
  questions: { type: Number, default: 0 },
  answeredQuestions: { type: Number, default: 0 },
  averageResponseTime: { type: Number },
}, { _id: false });

const ListingVariationSchema = new Schema<IListingVariation>({
  id: { type: String },
  attributeCombinations: [{
    id: { type: String, required: true },
    valueId: { type: String },
    valueName: { type: String, required: true },
  }],
  price: { type: Number, required: true },
  availableQuantity: { type: Number, required: true },
  pictureIds: [{ type: String }],
  attributes: [{
    id: { type: String, required: true },
    valueName: { type: String, required: true },
  }],
}, { _id: false });

const ListingShippingSchema = new Schema<IListingShipping>({
  mode: { type: String, enum: ['me2', 'custom', 'not_specified'], default: 'me2' },
  localPickUp: { type: Boolean, default: false },
  freeShipping: { type: Boolean, default: false },
  dimensions: {
    height: { type: Number },
    width: { type: Number },
    length: { type: Number },
    weight: { type: Number },
  },
}, { _id: false });

const HealthIssueSchema = new Schema({
  type: { type: String, enum: ['critical', 'warning', 'tip'], required: true },
  field: { type: String, required: true },
  message: { type: String, required: true },
  howToFix: { type: String, required: true },
}, { _id: false });

const ListingSchema = new Schema<ListingDocument>({
  mlId: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  price: { type: Number, required: true },
  currencyId: { type: String, default: 'BRL' },
  availableQuantity: { type: Number, default: 0 },
  soldQuantity: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['active', 'paused', 'closed', 'under_review', 'draft'],
    default: 'active'
  },
  condition: {
    type: String,
    enum: ['new', 'used', 'refurbished'],
    default: 'new'
  },
  categoryId: { type: String, required: true },
  categoryName: { type: String },
  thumbnail: { type: String },
  pictures: [{ type: String }],
  permalink: { type: String },
  description: { type: String },
  attributes: [{
    id: { type: String },
    name: { type: String },
    valueName: { type: String },
  }],
  variations: [ListingVariationSchema],
  shipping: ListingShippingSchema,
  metrics: { type: ListingMetricsSchema, default: {} },
  healthScore: { type: Number },
  healthIssues: [HealthIssueSchema],
  chatSessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession' },
  lastSyncAt: { type: Date, default: Date.now },
}, {
  timestamps: true,
});

// Indexes (mlId already has unique index)
ListingSchema.index({ status: 1 });
ListingSchema.index({ healthScore: 1 });
ListingSchema.index({ categoryId: 1 });
ListingSchema.index({ lastSyncAt: 1 });

export const Listing: Model<ListingDocument> =
  mongoose.models.Listing || mongoose.model<ListingDocument>('Listing', ListingSchema);
