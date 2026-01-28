/**
 * Listing Builder - Publish to Mercado Livre
 */
import { NextRequest, NextResponse } from 'next/server';
import { draftToMLFormat, ListingDraft } from '@/services/listingBuilder';
import { createListing } from '@/services/mercadolivre';
import { Listing } from '@/models/Listing';
import { ChatSession } from '@/models/ChatSession';
import connectDB from '@/lib/mongodb';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { draft, sessionId }: { draft: ListingDraft; sessionId?: string } = body;

    if (!draft) {
      return NextResponse.json(
        { error: 'draft é obrigatório' },
        { status: 400 }
      );
    }

    // Convert draft to ML format
    const mlData = draftToMLFormat(draft);

    // Create on Mercado Livre
    const newListing = await createListing(mlData);

    // Save to local database
    await connectDB();

    const localListing = await Listing.create({
      mlId: newListing.id,
      title: newListing.title,
      price: newListing.price,
      currencyId: newListing.currency_id,
      availableQuantity: newListing.available_quantity,
      soldQuantity: 0,
      status: newListing.status,
      condition: newListing.condition,
      categoryId: newListing.category_id,
      thumbnail: newListing.thumbnail,
      pictures: newListing.pictures?.map(p => p.secure_url || p.url) || [],
      permalink: newListing.permalink,
      description: draft.description,
      attributes: newListing.attributes,
      variations: draft.variations?.map(v => ({
        attributeCombinations: v.attributeCombinations,
        price: v.price,
        availableQuantity: v.availableQuantity,
        pictureIds: v.pictureIds,
      })),
      shipping: draft.shipping ? {
        mode: draft.shipping.mode,
        freeShipping: draft.shipping.freeShipping,
        localPickUp: false,
        dimensions: draft.shipping.dimensions,
      } : undefined,
      lastSyncAt: new Date(),
    });

    // Link session to the new listing if session exists
    if (sessionId) {
      await ChatSession.findByIdAndUpdate(sessionId, {
        listingId: localListing._id,
        title: `Anúncio: ${newListing.title.slice(0, 30)}...`,
        type: 'listing',
      });
    }

    return NextResponse.json({
      success: true,
      listing: {
        id: newListing.id,
        localId: localListing._id.toString(),
        title: newListing.title,
        price: newListing.price,
        status: newListing.status,
        permalink: newListing.permalink,
        thumbnail: newListing.thumbnail,
      },
    });
  } catch (error: any) {
    console.error('Publish error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao publicar anúncio' },
      { status: 500 }
    );
  }
}
