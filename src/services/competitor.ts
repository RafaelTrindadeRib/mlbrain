/**
 * Competitor Analysis Service
 */
import { searchProducts, SearchResult, SearchFilters, getListing } from './mercadolivre';

export interface CompetitorAnalysis {
  query: string;
  category?: string;
  totalResults: number;
  priceStats: {
    min: number;
    max: number;
    avg: number;
    median: number;
    percentiles: {
      p25: number;
      p50: number;
      p75: number;
    };
  };
  topSellers: Array<{
    id: string;
    nickname: string;
    listingCount: number;
    avgPrice: number;
  }>;
  titlePatterns: Array<{
    pattern: string;
    count: number;
    avgPrice: number;
  }>;
  shippingStats: {
    freeShippingPercent: number;
    avgPriceWithFreeShipping: number;
    avgPriceWithoutFreeShipping: number;
  };
  recommendations: string[];
}

export interface ListingComparison {
  myListing: {
    id: string;
    title: string;
    price: number;
  };
  competitors: Array<{
    id: string;
    title: string;
    price: number;
    priceDiff: number;
    priceDiffPercent: number;
    hasFreeShipping: boolean;
    soldQuantity: number;
  }>;
  pricePosition: 'lowest' | 'below_avg' | 'average' | 'above_avg' | 'highest';
  suggestions: string[];
}

/**
 * Analyze competitors for a search query
 */
export async function analyzeCompetitors(
  query: string,
  filters: SearchFilters = {}
): Promise<CompetitorAnalysis> {
  const results = await searchProducts(query, {
    ...filters,
    limit: 50,
  });

  const items = results.results;
  const recommendations: string[] = [];

  // Price statistics
  const prices = items.map(i => i.price).filter(p => p > 0).sort((a, b) => a - b);
  const priceStats = calculatePriceStats(prices);

  // Top sellers analysis
  const sellerMap = new Map<number, { nickname: string; listings: SearchResult[] }>();

  for (const item of items) {
    const sellerId = item.seller.id;
    if (!sellerMap.has(sellerId)) {
      sellerMap.set(sellerId, { nickname: item.seller.nickname, listings: [] });
    }
    sellerMap.get(sellerId)!.listings.push(item);
  }

  const topSellers = Array.from(sellerMap.entries())
    .map(([id, data]) => ({
      id: String(id),
      nickname: data.nickname,
      listingCount: data.listings.length,
      avgPrice: data.listings.reduce((sum, l) => sum + l.price, 0) / data.listings.length,
    }))
    .sort((a, b) => b.listingCount - a.listingCount)
    .slice(0, 5);

  // Title patterns
  const titlePatterns = analyzeTitle(items);

  // Shipping stats
  const freeShippingItems = items.filter(i => i.shipping?.free_shipping);
  const noFreeShippingItems = items.filter(i => !i.shipping?.free_shipping);

  const shippingStats = {
    freeShippingPercent: items.length > 0 ? (freeShippingItems.length / items.length) * 100 : 0,
    avgPriceWithFreeShipping: freeShippingItems.length > 0
      ? freeShippingItems.reduce((sum, i) => sum + i.price, 0) / freeShippingItems.length
      : 0,
    avgPriceWithoutFreeShipping: noFreeShippingItems.length > 0
      ? noFreeShippingItems.reduce((sum, i) => sum + i.price, 0) / noFreeShippingItems.length
      : 0,
  };

  // Generate recommendations
  if (shippingStats.freeShippingPercent > 70) {
    recommendations.push('Maioria dos concorrentes oferece frete grátis - considere incluir');
  }

  if (topSellers.length > 0 && topSellers[0].listingCount > 5) {
    recommendations.push(`Vendedor dominante: ${topSellers[0].nickname} com ${topSellers[0].listingCount} anúncios`);
  }

  if (priceStats.max / priceStats.min > 3) {
    recommendations.push('Grande variação de preços - oportunidade para diferenciação');
  }

  // Title recommendations based on patterns
  if (titlePatterns.length > 0) {
    const topPattern = titlePatterns[0];
    recommendations.push(`Padrão de título popular: "${topPattern.pattern}" (${topPattern.count} anúncios)`);
  }

  return {
    query,
    category: filters.category,
    totalResults: results.total,
    priceStats,
    topSellers,
    titlePatterns,
    shippingStats,
    recommendations,
  };
}

/**
 * Compare a specific listing against competitors
 */
export async function compareListing(
  listingId: string,
  competitorIds?: string[]
): Promise<ListingComparison> {
  const myListing = await getListing(listingId);

  // If no competitor IDs provided, search for similar
  let competitors: SearchResult[] = [];

  if (competitorIds && competitorIds.length > 0) {
    // Fetch specific competitors
    const fetchPromises = competitorIds.map(id => getListing(id));
    const listings = await Promise.all(fetchPromises);
    competitors = listings.map(l => ({
      id: l.id,
      title: l.title,
      price: l.price,
      currency_id: l.currency_id,
      available_quantity: l.available_quantity,
      sold_quantity: l.sold_quantity,
      condition: l.condition,
      thumbnail: l.thumbnail,
      permalink: l.permalink,
      shipping: {
        free_shipping: l.shipping?.free_shipping || false,
      },
      seller: { id: 0, nickname: '' },
      attributes: l.attributes,
    }));
  } else {
    // Search for similar products
    const results = await searchProducts(myListing.title, {
      category: myListing.category_id,
      limit: 20,
    });
    competitors = results.results.filter(r => r.id !== listingId);
  }

  // Calculate comparisons
  const competitorData = competitors.map(comp => ({
    id: comp.id,
    title: comp.title,
    price: comp.price,
    priceDiff: myListing.price - comp.price,
    priceDiffPercent: ((myListing.price - comp.price) / comp.price) * 100,
    hasFreeShipping: comp.shipping?.free_shipping || false,
    soldQuantity: comp.sold_quantity,
  }));

  // Determine price position
  const allPrices = [myListing.price, ...competitors.map(c => c.price)].sort((a, b) => a - b);
  const myPosition = allPrices.indexOf(myListing.price);
  const positionPercent = myPosition / (allPrices.length - 1);

  let pricePosition: ListingComparison['pricePosition'];
  if (positionPercent <= 0.1) pricePosition = 'lowest';
  else if (positionPercent <= 0.4) pricePosition = 'below_avg';
  else if (positionPercent <= 0.6) pricePosition = 'average';
  else if (positionPercent <= 0.9) pricePosition = 'above_avg';
  else pricePosition = 'highest';

  // Generate suggestions
  const suggestions: string[] = [];

  if (pricePosition === 'highest' || pricePosition === 'above_avg') {
    const avgCompetitorPrice = competitors.reduce((sum, c) => sum + c.price, 0) / competitors.length;
    suggestions.push(`Seu preço está acima da média (R$ ${avgCompetitorPrice.toFixed(2)})`);
  }

  const competitorsWithFreeShipping = competitors.filter(c => c.shipping?.free_shipping).length;
  if (competitorsWithFreeShipping > competitors.length * 0.5 && !myListing.shipping?.free_shipping) {
    suggestions.push('Considere oferecer frete grátis - maioria dos concorrentes oferece');
  }

  const topSeller = competitorData.sort((a, b) => b.soldQuantity - a.soldQuantity)[0];
  if (topSeller && topSeller.soldQuantity > 50) {
    suggestions.push(`Concorrente mais vendido: "${topSeller.title.slice(0, 40)}..." com ${topSeller.soldQuantity} vendas`);
  }

  return {
    myListing: {
      id: myListing.id,
      title: myListing.title,
      price: myListing.price,
    },
    competitors: competitorData,
    pricePosition,
    suggestions,
  };
}

/**
 * Get price recommendation based on competitors
 */
export async function getPriceRecommendation(
  title: string,
  category?: string
): Promise<{
  recommendedPrice: number;
  reasoning: string;
  range: { min: number; max: number };
  strategy: 'competitive' | 'average' | 'premium';
}> {
  const results = await searchProducts(title, {
    category,
    limit: 30,
  });

  if (results.results.length === 0) {
    return {
      recommendedPrice: 0,
      reasoning: 'Não foram encontrados produtos similares',
      range: { min: 0, max: 0 },
      strategy: 'average',
    };
  }

  const prices = results.results.map(r => r.price).sort((a, b) => a - b);
  const avg = prices.reduce((sum, p) => sum + p, 0) / prices.length;
  const p25 = prices[Math.floor(prices.length * 0.25)];
  const p75 = prices[Math.floor(prices.length * 0.75)];

  // Recommend slightly below average for competitiveness
  const recommendedPrice = Math.round(avg * 0.95 * 100) / 100;

  return {
    recommendedPrice,
    reasoning: `Baseado em ${results.results.length} anúncios similares. Média: R$ ${avg.toFixed(2)}`,
    range: { min: p25, max: p75 },
    strategy: 'competitive',
  };
}

// Helper functions

function calculatePriceStats(prices: number[]): CompetitorAnalysis['priceStats'] {
  if (prices.length === 0) {
    return {
      min: 0,
      max: 0,
      avg: 0,
      median: 0,
      percentiles: { p25: 0, p50: 0, p75: 0 },
    };
  }

  const sorted = [...prices].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);

  return {
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: sum / sorted.length,
    median: sorted[Math.floor(sorted.length / 2)],
    percentiles: {
      p25: sorted[Math.floor(sorted.length * 0.25)],
      p50: sorted[Math.floor(sorted.length * 0.50)],
      p75: sorted[Math.floor(sorted.length * 0.75)],
    },
  };
}

function analyzeTitle(items: SearchResult[]): CompetitorAnalysis['titlePatterns'] {
  const wordCounts = new Map<string, { count: number; totalPrice: number }>();

  // Extract common words/phrases
  for (const item of items) {
    const words = item.title.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 3); // Ignore short words

    const uniqueWords = [...new Set(words)];

    for (const word of uniqueWords) {
      if (!wordCounts.has(word)) {
        wordCounts.set(word, { count: 0, totalPrice: 0 });
      }
      const data = wordCounts.get(word)!;
      data.count++;
      data.totalPrice += item.price;
    }
  }

  // Convert to array and sort by count
  return Array.from(wordCounts.entries())
    .map(([word, data]) => ({
      pattern: word,
      count: data.count,
      avgPrice: data.totalPrice / data.count,
    }))
    .filter(p => p.count >= 3) // At least 3 occurrences
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}
