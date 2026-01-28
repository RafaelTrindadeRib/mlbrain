/**
 * ML Metrics API
 */
import { NextRequest, NextResponse } from 'next/server';
import { getListingMetrics } from '@/services/mercadolivre';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const listingId = searchParams.get('listingId');

    if (!listingId) {
      return NextResponse.json(
        { error: 'listingId é obrigatório' },
        { status: 400 }
      );
    }

    const metrics = await getListingMetrics(listingId);

    return NextResponse.json(metrics);
  } catch (error: any) {
    console.error('Error fetching metrics:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar métricas' },
      { status: 500 }
    );
  }
}
