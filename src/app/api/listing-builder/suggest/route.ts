/**
 * Listing Builder - Suggest field value
 */
import { NextRequest, NextResponse } from 'next/server';
import { suggestField, getAttributesForCategory } from '@/services/listingBuilder';
import { getPriceRecommendation } from '@/services/competitor';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { field, currentDraft, userRequest, imageUrl } = body;

    if (!field) {
      return NextResponse.json(
        { error: 'field é obrigatório' },
        { status: 400 }
      );
    }

    // Special handling for attributes
    if (field === 'attributes' && currentDraft.categoryId) {
      const attributes = await getAttributesForCategory(currentDraft.categoryId);
      return NextResponse.json({
        required: attributes.required,
        optional: attributes.optional,
        variations: attributes.variations,
      });
    }

    // Special handling for detailed price analysis
    if (field === 'price-analysis' && currentDraft.title) {
      const recommendation = await getPriceRecommendation(
        currentDraft.title,
        currentDraft.categoryId
      );
      return NextResponse.json(recommendation);
    }

    // Generic field suggestion
    const suggestion = await suggestField(field, {
      currentDraft,
      userRequest,
      imageUrl,
    });

    return NextResponse.json(suggestion);
  } catch (error: any) {
    console.error('Suggest error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao gerar sugestão' },
      { status: 500 }
    );
  }
}
