/**
 * Audio Transcription API (Whisper)
 */
import { NextRequest, NextResponse } from 'next/server';
import { transcribeAudio } from '@/services/media';
import { Media } from '@/models/Media';
import connectDB from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { audioUrl, mediaId } = body;

    if (!audioUrl && !mediaId) {
      return NextResponse.json(
        { error: 'audioUrl ou mediaId é obrigatório' },
        { status: 400 }
      );
    }

    let url = audioUrl;
    let s3Key: string | undefined;

    // If mediaId provided, get info from database
    if (mediaId) {
      await connectDB();
      const media = await Media.findById(mediaId);

      if (!media) {
        return NextResponse.json(
          { error: 'Mídia não encontrada' },
          { status: 404 }
        );
      }

      url = media.s3Url;
      s3Key = media.s3Key;
    }

    const result = await transcribeAudio(url, s3Key);

    // Update media record with transcription if mediaId provided
    if (mediaId) {
      await connectDB();
      await Media.findByIdAndUpdate(mediaId, {
        analysis: {
          type: 'transcription',
          result: result.text,
          cost: result.cost,
          processedAt: new Date(),
        },
      });
    }

    return NextResponse.json({
      text: result.text,
      duration: result.duration,
      cost: result.cost,
    });
  } catch (error: any) {
    console.error('Transcription error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro na transcrição' },
      { status: 500 }
    );
  }
}
