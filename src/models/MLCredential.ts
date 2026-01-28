import mongoose, { Schema, Document, Model } from 'mongoose';
import { encrypt, decrypt } from '@/lib/encryption';

export type SellerLevel = 'newbie' | 'bronze' | 'silver' | 'gold' | 'platinum';

export interface IMLCredential {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  mlUserId: string;
  nickname: string;
  sellerLevel: SellerLevel;
  reputation?: number;
  totalSales?: number;
  activeListings?: number;
  accountAge?: number;
  profilePicture?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MLCredentialDocument extends Document, Omit<IMLCredential, 'accessToken' | 'refreshToken'> {
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string;
  getAccessToken(): string;
  getRefreshToken(): string;
  setTokens(accessToken: string, refreshToken: string): void;
  isExpired(): boolean;
  isExpiringSoon(minutesThreshold?: number): boolean;
}

const MLCredentialSchema = new Schema<MLCredentialDocument>({
  accessTokenEncrypted: { type: String, required: true },
  refreshTokenEncrypted: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  mlUserId: { type: String, required: true, unique: true },
  nickname: { type: String, required: true },
  sellerLevel: {
    type: String,
    enum: ['newbie', 'bronze', 'silver', 'gold', 'platinum'],
    default: 'newbie'
  },
  reputation: { type: Number },
  totalSales: { type: Number, default: 0 },
  activeListings: { type: Number, default: 0 },
  accountAge: { type: Number }, // days
  profilePicture: { type: String },
}, {
  timestamps: true,
});

// Methods
MLCredentialSchema.methods.getAccessToken = function(): string {
  return decrypt(this.accessTokenEncrypted);
};

MLCredentialSchema.methods.getRefreshToken = function(): string {
  return decrypt(this.refreshTokenEncrypted);
};

MLCredentialSchema.methods.setTokens = function(accessToken: string, refreshToken: string): void {
  this.accessTokenEncrypted = encrypt(accessToken);
  this.refreshTokenEncrypted = encrypt(refreshToken);
};

MLCredentialSchema.methods.isExpired = function(): boolean {
  return new Date() >= this.expiresAt;
};

MLCredentialSchema.methods.isExpiringSoon = function(minutesThreshold: number = 30): boolean {
  const threshold = new Date(Date.now() + minutesThreshold * 60 * 1000);
  return threshold >= this.expiresAt;
};

// Indexes (mlUserId already has unique index)
MLCredentialSchema.index({ expiresAt: 1 });

export const MLCredential: Model<MLCredentialDocument> =
  mongoose.models.MLCredential || mongoose.model<MLCredentialDocument>('MLCredential', MLCredentialSchema);
