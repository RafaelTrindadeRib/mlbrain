/**
 * ML Listings API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getListings, createListing, CreateListingData } from '@/services/mercadolivre';
import { Listing } from '@/models/Listing';
import { analyzeListingHealth } from '@/services/listingAnalyzer';
import connectDB from '@/lib/mongodb';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status') as 'active' | 'paused' | 'closed' | undefined;
    const offset = parseInt(searchParams.get('offset') || '0');
    const limit = parseInt(searchParams.get('limit') || '50');
    const sync = searchParams.get('sync') === 'true';

    const { listings, total } = await getListings({ status, offset, limit });

    // Optionally sync to local DB with health analysis
    if (sync) {
      await connectDB();

      for (const mlListing of listings) {
        const localListing = {
          mlId: mlListing.id,
          title: mlListing.title,
          price: mlListing.price,
          currencyId: mlListing.currency_id,
          availableQuantity: mlListing.available_quantity,
          soldQuantity: mlListing.sold_quantity,
          status: mlListing.status,
          condition: mlListing.condition,
          categoryId: mlListing.category_id,
          thumbnail: mlListing.thumbnail,
          pictures: mlListing.pictures?.map(p => p.secure_url || p.url) || [],
          permalink: mlListing.permalink,
          attributes: mlListing.attributes,
          shipping: mlListing.shipping ? {
            mode: mlListing.shipping.mode as any,
            freeShipping: mlListing.shipping.free_shipping,
            localPickUp: mlListing.shipping.local_pick_up,
          } : undefined,
          lastSyncAt: new Date(),
        };

        await Listing.findOneAndUpdate(
          { mlId: mlListing.id },
          localListing,
          { upsert: true, new: true }
        );
      }
    }

    return NextResponse.json({
      listings,
      total,
      offset,
      limit,
    });
  } catch (error: any) {
    console.error('Error fetching listings:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar anúncios' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body: CreateListingData = await request.json();

    const newListing = await createListing(body);

    // Save to local DB
    await connectDB();
    await Listing.create({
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
      lastSyncAt: new Date(),
    });

    return NextResponse.json(newListing, { status: 201 });
  } catch (error: any) {
    console.error('Error creating listing:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao criar anúncio' },
      { status: 500 }
    );
  }
}
