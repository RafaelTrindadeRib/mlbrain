/**
 * File Upload API
 * Supports both S3 upload and base64 fallback for image analysis
 */
import { NextRequest, NextResponse } from 'next/server';
import { uploadFile, validateFile } from '@/services/s3';
import { Media } from '@/models/Media';
import connectDB from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const sessionId = formData.get('sessionId') as string | null;
    const listingId = formData.get('listingId') as string | null;

    if (!file) {
      return NextResponse.json(
        { error: 'Arquivo é obrigatório' },
        { status: 400 }
      );
    }

    // Validate file
    const validation = validateFile(file.size, file.type);

    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const folder = validation.type === 'image' ? 'images' : validation.type === 'audio' ? 'audio' : 'files';

    // Check if S3 is configured
    const hasS3Config = process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;

    let url: string;
    let key: string | undefined;

    if (hasS3Config) {
      try {
        // Upload to S3
        const uploadResult = await uploadFile(buffer, file.name, file.type, folder);
        url = uploadResult.url;
        key = uploadResult.key;
      } catch (s3Error: any) {
        console.error('S3 upload failed, falling back to base64:', s3Error.message);
        // Fallback to base64 for images
        if (validation.type === 'image') {
          const base64 = buffer.toString('base64');
          url = `data:${file.type};base64,${base64}`;
        } else {
          throw s3Error;
        }
      }
    } else {
      // No S3 config - use base64 for images
      if (validation.type === 'image') {
        const base64 = buffer.toString('base64');
        url = `data:${file.type};base64,${base64}`;
        console.log('Using base64 for image (no S3 config)');
      } else {
        return NextResponse.json(
          { error: 'S3 não configurado. Configure AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY para upload de arquivos.' },
          { status: 500 }
        );
      }
    }

    // Save to database if MongoDB is available
    let mediaId: string | undefined;
    try {
      await connectDB();
      const media = await Media.create({
        chatSessionId: sessionId || undefined,
        listingId: listingId || undefined,
        type: validation.type,
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        s3Key: key || 'base64',
        s3Url: key ? url : undefined, // Don't store base64 in DB
      });
      mediaId = media._id.toString();
    } catch (dbError: any) {
      console.error('DB save failed:', dbError.message);
      // Continue without saving to DB
    }

    return NextResponse.json({
      id: mediaId,
      url,
      key,
      type: validation.type,
      filename: file.name,
      size: file.size,
    });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro no upload' },
      { status: 500 }
    );
  }
}
