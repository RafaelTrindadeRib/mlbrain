/**
 * Listing Builder - Validate draft
 */
import { NextRequest, NextResponse } from 'next/server';
import { validateListingDraft, ListingDraft } from '@/services/listingBuilder';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const draft: ListingDraft = body.draft;

    if (!draft) {
      return NextResponse.json(
        { error: 'draft é obrigatório' },
        { status: 400 }
      );
    }

    const validation = await validateListingDraft(draft);

    return NextResponse.json(validation);
  } catch (error: any) {
    console.error('Validation error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro na validação' },
      { status: 500 }
    );
  }
}
