/**
 * Image Analysis API (GPT-4o Vision)
 */
import { NextRequest, NextResponse } from 'next/server';
import { analyzeImage, analyzeListingImage } from '@/services/media';
import { Media } from '@/models/Media';
import connectDB from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageUrl, mediaId, context, mode } = body;

    if (!imageUrl && !mediaId) {
      return NextResponse.json(
        { error: 'imageUrl ou mediaId é obrigatório' },
        { status: 400 }
      );
    }

    let url = imageUrl;

    // If mediaId provided, get URL from database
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
    }

    let analysis;
    let cost = 0;

    if (mode === 'listing') {
      // Quick listing quality check
      analysis = await analyzeListingImage(url);
    } else {
      // Full product analysis
      const result = await analyzeImage(url, context);
      analysis = result;
      cost = result.cost;
    }

    // Update media record with analysis if mediaId provided
    if (mediaId) {
      await connectDB();
      await Media.findByIdAndUpdate(mediaId, {
        analysis: {
          type: 'vision',
          result: JSON.stringify(analysis),
          cost,
          processedAt: new Date(),
        },
      });
    }

    return NextResponse.json({
      analysis,
      cost,
    });
  } catch (error: any) {
    console.error('Analysis error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro na análise' },
      { status: 500 }
    );
  }
}
