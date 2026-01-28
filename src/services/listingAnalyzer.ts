/**
 * Listing Health Analyzer
 * Analyzes listings and provides improvement suggestions
 */
import { IListing } from '@/models/Listing';
import { analyzeListingImages } from './media';
import { searchProducts } from './mercadolivre';

export type IssueType = 'critical' | 'warning' | 'tip';

export interface HealthIssue {
  type: IssueType;
  field: string;
  message: string;
  howToFix: string;
  impact?: string;
}

export interface HealthAnalysis {
  score: number;
  issues: HealthIssue[];
  suggestions: string[];
  categoryBreakdown: {
    images: number;
    title: number;
    price: number;
    shipping: number;
    attributes: number;
    performance: number;
  };
}

/**
 * Analyze a listing's health and return issues/suggestions
 */
export async function analyzeListingHealth(
  listing: IListing,
  options: {
    analyzeImages?: boolean;
    analyzeCompetitors?: boolean;
  } = {}
): Promise<HealthAnalysis> {
  const issues: HealthIssue[] = [];
  const suggestions: string[] = [];
  const scores = {
    images: 100,
    title: 100,
    price: 100,
    shipping: 100,
    attributes: 100,
    performance: 100,
  };

  // ==================== IMAGES ====================
  const imageCount = listing.pictures?.length || 0;

  if (imageCount === 0) {
    issues.push({
      type: 'critical',
      field: 'pictures',
      message: 'Anúncio sem imagens',
      howToFix: 'Adicione pelo menos 6 imagens do produto',
      impact: 'Anúncios sem imagens não aparecem nas buscas',
    });
    scores.images = 0;
  } else if (imageCount < 3) {
    issues.push({
      type: 'critical',
      field: 'pictures',
      message: `Apenas ${imageCount} imagem(ns)`,
      howToFix: 'Adicione mais imagens. Recomendado: 6 ou mais',
      impact: 'Poucos ângulos reduzem a confiança do comprador',
    });
    scores.images = 30;
  } else if (imageCount < 6) {
    issues.push({
      type: 'warning',
      field: 'pictures',
      message: `${imageCount} imagens (recomendado: 6+)`,
      howToFix: 'Adicione mais imagens mostrando detalhes do produto',
      impact: 'Mais fotos aumentam a conversão em até 25%',
    });
    scores.images = 60;
  }

  // Check for video
  // Note: video_id would need to be checked via the ML API
  // For now, we'll add as a tip
  suggestions.push('Adicionar vídeo do produto pode aumentar vendas em 30%');

  // Analyze image quality if requested
  if (options.analyzeImages && listing.pictures && listing.pictures.length > 0) {
    try {
      const imageAnalysis = await analyzeListingImages(listing.pictures);

      if (imageAnalysis.overallQuality === 'poor') {
        issues.push({
          type: 'critical',
          field: 'pictures',
          message: 'Qualidade das imagens inadequada',
          howToFix: 'Refaça as fotos com melhor iluminação e fundo branco',
        });
        scores.images = Math.min(scores.images, 40);
      }

      imageAnalysis.suggestions.forEach(s => suggestions.push(s));
    } catch (error) {
      console.error('Error analyzing images:', error);
    }
  }

  // ==================== TITLE ====================
  const titleLength = listing.title?.length || 0;

  if (titleLength < 20) {
    issues.push({
      type: 'critical',
      field: 'title',
      message: 'Título muito curto',
      howToFix: 'Use título mais descritivo com palavras-chave relevantes',
      impact: 'Títulos curtos não ranqueiam bem nas buscas',
    });
    scores.title = 30;
  } else if (titleLength < 40) {
    issues.push({
      type: 'warning',
      field: 'title',
      message: 'Título pode ser mais descritivo',
      howToFix: 'Aproveite os 60 caracteres para incluir mais palavras-chave',
    });
    scores.title = 70;
  }

  // Check for good title practices
  const titleLower = listing.title?.toLowerCase() || '';
  const hasBrand = listing.attributes?.some(a => a.id === 'BRAND' && a.valueName);

  if (!titleLower.includes('kit') && !titleLower.includes('combo') && hasBrand) {
    // Title should include brand for SEO
    const brand = listing.attributes?.find(a => a.id === 'BRAND')?.valueName;
    if (brand && !titleLower.includes(brand.toLowerCase())) {
      suggestions.push(`Inclua a marca "${brand}" no título para melhor SEO`);
    }
  }

  // ==================== PRICE ====================
  if (options.analyzeCompetitors) {
    try {
      const competitors = await searchProducts(listing.title, {
        category: listing.categoryId,
        limit: 20,
      });

      if (competitors.priceRange.avg > 0) {
        const priceDiff = ((listing.price - competitors.priceRange.avg) / competitors.priceRange.avg) * 100;

        if (priceDiff > 20) {
          issues.push({
            type: 'warning',
            field: 'price',
            message: `Preço ${Math.round(priceDiff)}% acima da média`,
            howToFix: `Média dos concorrentes: R$ ${competitors.priceRange.avg.toFixed(2)}`,
            impact: 'Preço alto pode reduzir vendas',
          });
          scores.price = 60;
        } else if (priceDiff < -30) {
          issues.push({
            type: 'tip',
            field: 'price',
            message: `Preço ${Math.abs(Math.round(priceDiff))}% abaixo da média`,
            howToFix: 'Considere aumentar o preço para melhorar a margem',
          });
          scores.price = 85; // Not really a problem
        }
      }
    } catch (error) {
      console.error('Error analyzing competitors:', error);
    }
  }

  // ==================== SHIPPING ====================
  if (!listing.shipping?.freeShipping) {
    issues.push({
      type: 'warning',
      field: 'shipping',
      message: 'Sem frete grátis',
      howToFix: 'Ative frete grátis ou inclua no preço do produto',
      impact: 'Frete grátis é filtro comum nas buscas',
    });
    scores.shipping = 60;
  }

  if (listing.shipping?.mode !== 'me2') {
    issues.push({
      type: 'tip',
      field: 'shipping',
      message: 'Não usa Mercado Envios',
      howToFix: 'Mercado Envios oferece melhor experiência e proteção',
    });
    scores.shipping = Math.min(scores.shipping, 80);
  }

  // ==================== ATTRIBUTES ====================
  const attributeCount = listing.attributes?.length || 0;

  if (attributeCount < 3) {
    issues.push({
      type: 'warning',
      field: 'attributes',
      message: 'Poucos atributos preenchidos',
      howToFix: 'Preencha todos os atributos disponíveis da categoria',
      impact: 'Atributos melhoram a classificação nas buscas',
    });
    scores.attributes = 50;
  } else if (attributeCount < 6) {
    issues.push({
      type: 'tip',
      field: 'attributes',
      message: 'Preencha mais atributos',
      howToFix: 'Quanto mais atributos, melhor o ranqueamento',
    });
    scores.attributes = 75;
  }

  // ==================== PERFORMANCE ====================
  if (listing.metrics) {
    const { visits, sales, conversion, questions, answeredQuestions } = listing.metrics;

    // Low conversion
    if (visits > 100 && conversion < 1) {
      issues.push({
        type: 'warning',
        field: 'metrics',
        message: `Conversão baixa: ${conversion.toFixed(2)}%`,
        howToFix: 'Revise preço, fotos e título. A média do ML é 2-3%',
      });
      scores.performance = 50;
    }

    // Unanswered questions
    const unanswered = questions - answeredQuestions;
    if (unanswered > 0) {
      issues.push({
        type: 'critical',
        field: 'questions',
        message: `${unanswered} pergunta(s) sem resposta`,
        howToFix: 'Responda todas as perguntas rapidamente',
        impact: 'Perguntas não respondidas prejudicam a reputação',
      });
      scores.performance = Math.min(scores.performance, 60);
    }

    // Low visits
    if (visits < 50 && sales === 0) {
      issues.push({
        type: 'tip',
        field: 'metrics',
        message: 'Poucas visitas no anúncio',
        howToFix: 'Melhore o título e considere usar Mercado Ads',
      });
      scores.performance = Math.min(scores.performance, 70);
    }
  }

  // ==================== DESCRIPTION ====================
  const descLength = listing.description?.length || 0;

  if (descLength < 100) {
    issues.push({
      type: 'warning',
      field: 'description',
      message: 'Descrição muito curta',
      howToFix: 'Adicione mais detalhes sobre o produto, benefícios e diferenciais',
    });
  } else if (descLength < 300) {
    suggestions.push('Expanda a descrição com mais detalhes do produto');
  }

  // ==================== CALCULATE OVERALL SCORE ====================
  const weights = {
    images: 0.25,
    title: 0.20,
    price: 0.15,
    shipping: 0.15,
    attributes: 0.10,
    performance: 0.15,
  };

  const overallScore = Math.round(
    scores.images * weights.images +
    scores.title * weights.title +
    scores.price * weights.price +
    scores.shipping * weights.shipping +
    scores.attributes * weights.attributes +
    scores.performance * weights.performance
  );

  return {
    score: overallScore,
    issues: issues.sort((a, b) => {
      const priority = { critical: 0, warning: 1, tip: 2 };
      return priority[a.type] - priority[b.type];
    }),
    suggestions,
    categoryBreakdown: scores,
  };
}

/**
 * Get health status label based on score
 */
export function getHealthLabel(score: number): {
  label: string;
  color: string;
  emoji: string;
} {
  if (score >= 90) {
    return { label: 'Excelente', color: 'green', emoji: '🌟' };
  }
  if (score >= 75) {
    return { label: 'Bom', color: 'blue', emoji: '✅' };
  }
  if (score >= 60) {
    return { label: 'Regular', color: 'yellow', emoji: '⚠️' };
  }
  if (score >= 40) {
    return { label: 'Precisa Melhorar', color: 'orange', emoji: '🔶' };
  }
  return { label: 'Crítico', color: 'red', emoji: '🚨' };
}

/**
 * Batch analyze multiple listings
 */
export async function analyzeMultipleListings(
  listings: IListing[],
  options: { analyzeImages?: boolean; analyzeCompetitors?: boolean } = {}
): Promise<Map<string, HealthAnalysis>> {
  const results = new Map<string, HealthAnalysis>();

  // Process in parallel but with concurrency limit
  const batchSize = 5;
  for (let i = 0; i < listings.length; i += batchSize) {
    const batch = listings.slice(i, i + batchSize);
    const analyses = await Promise.all(
      batch.map(listing => analyzeListingHealth(listing, options))
    );

    batch.forEach((listing, index) => {
      results.set(listing.mlId, analyses[index]);
    });
  }

  return results;
}
