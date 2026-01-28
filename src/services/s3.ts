/**
 * AWS S3 Service for file uploads
 */
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'sa-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
  },
});

const BUCKET = process.env.AWS_S3_BUCKET || process.env.AWS_S3_BUCKET_NAME || 'mercado-livre-2025-rafaeltr';

// File size limits
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_AUDIO_SIZE = 25 * 1024 * 1024; // 25MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100MB

// Allowed MIME types
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/m4a'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

export interface UploadResult {
  key: string;
  url: string;
  bucket: string;
}

export interface FileValidation {
  valid: boolean;
  error?: string;
  type: 'image' | 'audio' | 'video' | 'document';
}

export function validateFile(size: number, mimeType: string): FileValidation {
  // Determine file type
  let type: 'image' | 'audio' | 'video' | 'document' = 'document';
  let maxSize = MAX_IMAGE_SIZE;
  let allowed = false;

  if (ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    type = 'image';
    maxSize = MAX_IMAGE_SIZE;
    allowed = true;
  } else if (ALLOWED_AUDIO_TYPES.includes(mimeType)) {
    type = 'audio';
    maxSize = MAX_AUDIO_SIZE;
    allowed = true;
  } else if (ALLOWED_VIDEO_TYPES.includes(mimeType)) {
    type = 'video';
    maxSize = MAX_VIDEO_SIZE;
    allowed = true;
  }

  if (!allowed) {
    return {
      valid: false,
      error: `Tipo de arquivo não permitido: ${mimeType}`,
      type,
    };
  }

  if (size > maxSize) {
    const maxMB = maxSize / (1024 * 1024);
    return {
      valid: false,
      error: `Arquivo muito grande. Máximo: ${maxMB}MB`,
      type,
    };
  }

  return { valid: true, type };
}

export async function uploadFile(
  buffer: Buffer,
  filename: string,
  contentType: string,
  folder: string = 'uploads'
): Promise<UploadResult> {
  const extension = filename.split('.').pop() || '';
  const key = `${folder}/${uuidv4()}.${extension}`;

  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });

  await s3Client.send(command);

  // Return presigned URL so OpenAI Vision can access it (valid for 1 hour)
  const url = await getPresignedUrl(key, 3600);

  return {
    key,
    url,
    bucket: BUCKET,
  };
}

export async function uploadFromUrl(
  imageUrl: string,
  folder: string = 'uploads'
): Promise<UploadResult> {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch image from URL: ${response.statusText}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get('content-type') || 'image/jpeg';
  const extension = contentType.split('/').pop() || 'jpg';
  const filename = `downloaded.${extension}`;

  return uploadFile(buffer, filename, contentType, folder);
}

export async function getPresignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
}

export async function deleteFile(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET,
    Key: key,
  });

  await s3Client.send(command);
}

export async function getFileBuffer(key: string): Promise<Buffer> {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
  });

  const response = await s3Client.send(command);
  const stream = response.Body;

  if (!stream) {
    throw new Error('No file body returned');
  }

  // Convert stream to buffer
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}
