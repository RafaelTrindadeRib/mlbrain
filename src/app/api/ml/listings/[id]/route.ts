/**
 * ML Single Listing API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getListing, getListingDescription, updateListing, pauseListing, activateListing, closeListing } from '@/services/mercadolivre';
import { getListingMetrics } from '@/services/mercadolivre';
import { analyzeListingHealth } from '@/services/listingAnalyzer';
import { Listing } from '@/models/Listing';
import connectDB from '@/lib/mongodb';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const includeDescription = searchParams.get('description') === 'true';
    const includeMetrics = searchParams.get('metrics') === 'true';
    const includeHealth = searchParams.get('health') === 'true';

    const [listing, description, metrics] = await Promise.all([
      getListing(id),
      includeDescription ? getListingDescription(id).catch(() => '') : Promise.resolve(undefined),
      includeMetrics ? getListingMetrics(id).catch(() => null) : Promise.resolve(undefined),
    ]);

    let health = undefined;
    if (includeHealth) {
      await connectDB();
      let localListing = await Listing.findOne({ mlId: id });

      if (!localListing) {
        // Create local listing for analysis
        localListing = await Listing.create({
          mlId: listing.id,
          title: listing.title,
          price: listing.price,
          currencyId: listing.currency_id,
          availableQuantity: listing.available_quantity,
          soldQuantity: listing.sold_quantity,
          status: listing.status,
          condition: listing.condition,
          categoryId: listing.category_id,
          thumbnail: listing.thumbnail,
          pictures: listing.pictures?.map(p => p.secure_url || p.url) || [],
          permalink: listing.permalink,
          description,
          attributes: listing.attributes,
          metrics: metrics ? {
            visits: metrics.visits.total,
            sales: metrics.sales.total,
            conversion: metrics.conversion,
            questions: metrics.questions.total,
            answeredQuestions: metrics.questions.total - metrics.questions.unanswered,
          } : undefined,
          shipping: listing.shipping ? {
            mode: listing.shipping.mode as any,
            freeShipping: listing.shipping.free_shipping,
            localPickUp: listing.shipping.local_pick_up,
          } : undefined,
          lastSyncAt: new Date(),
        });
      }

      health = await analyzeListingHealth(localListing.toObject());
    }

    return NextResponse.json({
      ...listing,
      description,
      metrics,
      health,
    });
  } catch (error: any) {
    console.error('Error fetching listing:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar anúncio' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Handle status changes
    if (body.status) {
      let updated;
      switch (body.status) {
        case 'paused':
          updated = await pauseListing(id);
          break;
        case 'active':
          updated = await activateListing(id);
          break;
        case 'closed':
          updated = await closeListing(id);
          break;
        default:
          updated = await updateListing(id, body);
      }

      // Update local DB
      await connectDB();
      await Listing.findOneAndUpdate(
        { mlId: id },
        { status: updated.status, lastSyncAt: new Date() }
      );

      return NextResponse.json(updated);
    }

    // Regular update
    const updated = await updateListing(id, body);

    // Update local DB
    await connectDB();
    await Listing.findOneAndUpdate(
      { mlId: id },
      { ...body, lastSyncAt: new Date() }
    );

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Error updating listing:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar anúncio' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Close listing on ML
    await closeListing(id);

    // Update local DB
    await connectDB();
    await Listing.findOneAndUpdate(
      { mlId: id },
      { status: 'closed', lastSyncAt: new Date() }
    );

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error closing listing:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao encerrar anúncio' },
      { status: 500 }
    );
  }
}
