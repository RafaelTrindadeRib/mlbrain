/**
 * ML Search API
 */
import { NextRequest, NextResponse } from 'next/server';
import { searchProducts, predictCategory } from '@/services/mercadolivre';
import { analyzeCompetitors, getPriceRecommendation } from '@/services/competitor';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, filters, analyze } = body;

    if (!query) {
      return NextResponse.json(
        { error: 'Query é obrigatório' },
        { status: 400 }
      );
    }

    // Basic search
    const searchResults = await searchProducts(query, filters);

    // Optional competitor analysis
    let analysis = undefined;
    if (analyze) {
      analysis = await analyzeCompetitors(query, filters);
    }

    return NextResponse.json({
      ...searchResults,
      analysis,
    });
  } catch (error: any) {
    console.error('Error searching:', error);
    return NextResponse.json(
      { error: error.message || 'Erro na busca' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');
    const category = searchParams.get('category') || undefined;
    const priceMin = searchParams.get('priceMin');
    const priceMax = searchParams.get('priceMax');
    const limit = searchParams.get('limit');

    if (!query) {
      return NextResponse.json(
        { error: 'Query (q) é obrigatório' },
        { status: 400 }
      );
    }

    const results = await searchProducts(query, {
      category,
      priceMin: priceMin ? parseFloat(priceMin) : undefined,
      priceMax: priceMax ? parseFloat(priceMax) : undefined,
      limit: limit ? parseInt(limit) : 20,
    });

    return NextResponse.json(results);
  } catch (error: any) {
    console.error('Error searching:', error);
    return NextResponse.json(
      { error: error.message || 'Erro na busca' },
      { status: 500 }
    );
  }
}
