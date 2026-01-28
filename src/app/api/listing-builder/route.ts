/**
 * Listing Builder API - Start with image analysis
 */
import { NextRequest, NextResponse } from 'next/server';
import { analyzeProductImage, ListingDraft } from '@/services/listingBuilder';
import { createSession } from '@/services/chatSession';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageUrl, context } = body;

    if (!imageUrl) {
      return NextResponse.json(
        { error: 'imageUrl é obrigatório' },
        { status: 400 }
      );
    }

    // Analyze the image and get suggestions
    const analysis = await analyzeProductImage(imageUrl, context);

    // Create a listing builder session
    const session = await createSession({
      type: 'listing-builder',
      title: analysis.suggestedTitle || 'Novo Anúncio',
      metadata: {
        imageUrl,
        analysis,
      },
    });

    // Create initial draft
    const draft: Partial<ListingDraft> = {
      title: analysis.suggestedTitle,
      categoryId: analysis.suggestedCategory.id,
      categoryName: analysis.suggestedCategory.name,
      price: analysis.suggestedPrice.value,
      priceReasoning: analysis.suggestedPrice.reasoning,
      description: analysis.suggestedDescription,
      condition: 'new',
      availableQuantity: 1,
      pictures: [imageUrl],
      attributes: analysis.detectedAttributes.map(a => ({
        id: a.id,
        name: a.name,
        valueName: a.valueName,
      })),
      shipping: {
        freeShipping: false,
        mode: 'me2',
      },
    };

    return NextResponse.json({
      sessionId: session._id.toString(),
      analysis,
      draft,
      suggestions: analysis.suggestions,
      qualityIssues: analysis.qualityIssues,
    });
  } catch (error: any) {
    console.error('Listing builder error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao analisar produto' },
      { status: 500 }
    );
  }
}
