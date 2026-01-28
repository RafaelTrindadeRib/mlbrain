/**
 * File Upload API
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

    // Upload to S3
    const buffer = Buffer.from(await file.arrayBuffer());
    const folder = validation.type === 'image' ? 'images' : validation.type === 'audio' ? 'audio' : 'files';

    const uploadResult = await uploadFile(buffer, file.name, file.type, folder);

    // Save to database
    await connectDB();

    const media = await Media.create({
      chatSessionId: sessionId || undefined,
      listingId: listingId || undefined,
      type: validation.type,
      filename: file.name,
      mimeType: file.type,
      size: file.size,
      s3Key: uploadResult.key,
      s3Url: uploadResult.url,
    });

    return NextResponse.json({
      id: media._id.toString(),
      url: uploadResult.url,
      key: uploadResult.key,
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
