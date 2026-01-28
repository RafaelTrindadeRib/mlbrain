/**
 * Listing Builder Service
 * Helps create new listings with AI assistance
 */
import OpenAI from 'openai';
import { analyzeImage } from './media';
import { searchProducts, predictCategory, validateListing, CreateListingData } from './mercadolivre';
import { getCategoryAttributes, CategoryAttribute } from './mlAttributes';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface ListingDraft {
  title: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  priceReasoning?: string;
  description: string;
  condition: 'new' | 'used' | 'refurbished';
  availableQuantity: number;
  pictures: string[];
  attributes: Array<{
    id: string;
    name?: string;
    valueName: string;
    valueId?: string;
  }>;
  variations?: Array<{
    attributeCombinations: Array<{ id: string; valueName: string; valueId?: string }>;
    price: number;
    availableQuantity: number;
    pictureIds: string[];
  }>;
  shipping: {
    freeShipping: boolean;
    mode: 'me2' | 'custom';
    dimensions?: {
      height: number;
      width: number;
      length: number;
      weight: number;
    };
  };
  saleTerms?: Array<{
    id: string;
    valueName: string;
  }>;
}

export interface ListingAnalysis {
  suggestedTitle: string;
  suggestedCategory: {
    id: string;
    name: string;
    path: string[];
  };
  suggestedPrice: {
    value: number;
    reasoning: string;
    competitorRange: { min: number; max: number; avg: number };
  };
  suggestedDescription: string;
  detectedAttributes: Array<{
    id: string;
    name: string;
    valueName: string;
    confidence: number;
  }>;
  qualityIssues: string[];
  suggestions: string[];
}

/**
 * Analyze a product image and generate initial listing suggestions
 */
export async function analyzeProductImage(
  imageUrl: string,
  context?: string
): Promise<ListingAnalysis> {
  // Get vision analysis
  const imageAnalysis = await analyzeImage(imageUrl, context);

  // Predict category
  let categoryPrediction: Array<{ id: string; name: string; path: Array<{ id: string; name: string }> }> = [];

  if (imageAnalysis.suggestedTitle) {
    try {
      categoryPrediction = await predictCategory(imageAnalysis.suggestedTitle);
    } catch (error) {
      console.error('Error predicting category:', error);
    }
  }

  const suggestedCategory = categoryPrediction[0] || {
    id: '',
    name: 'Não identificada',
    path: [],
  };

  // Get competitor prices
  let competitorRange = { min: 0, max: 0, avg: 0 };
  let priceReasoning = 'Preço sugerido com base na análise do produto';

  if (imageAnalysis.suggestedTitle) {
    try {
      const competitors = await searchProducts(imageAnalysis.suggestedTitle, {
        category: suggestedCategory.id,
        limit: 20,
      });

      competitorRange = competitors.priceRange;

      if (competitorRange.avg > 0) {
        priceReasoning = `Baseado em ${competitors.total} anúncios similares. Média: R$ ${competitorRange.avg.toFixed(2)}`;
      }
    } catch (error) {
      console.error('Error getting competitors:', error);
    }
  }

  // Suggest price based on competitors
  const suggestedPrice = competitorRange.avg > 0
    ? Math.round(competitorRange.avg * 0.95 * 100) / 100 // Slightly below average
    : 0;

  // Generate description
  const description = await generateDescription({
    title: imageAnalysis.suggestedTitle || '',
    brand: imageAnalysis.detectedBrand,
    model: imageAnalysis.detectedModel,
    imageDescription: imageAnalysis.description,
  });

  // Map detected attributes
  const detectedAttributes: ListingAnalysis['detectedAttributes'] = [];

  if (imageAnalysis.detectedBrand) {
    detectedAttributes.push({
      id: 'BRAND',
      name: 'Marca',
      valueName: imageAnalysis.detectedBrand,
      confidence: 0.8,
    });
  }

  if (imageAnalysis.detectedModel) {
    detectedAttributes.push({
      id: 'MODEL',
      name: 'Modelo',
      valueName: imageAnalysis.detectedModel,
      confidence: 0.7,
    });
  }

  return {
    suggestedTitle: imageAnalysis.suggestedTitle || '',
    suggestedCategory: {
      id: suggestedCategory.id,
      name: suggestedCategory.name,
      path: suggestedCategory.path?.map(p => p.name) || [],
    },
    suggestedPrice: {
      value: suggestedPrice,
      reasoning: priceReasoning,
      competitorRange,
    },
    suggestedDescription: description,
    detectedAttributes,
    qualityIssues: imageAnalysis.qualityIssues || [],
    suggestions: imageAnalysis.suggestions || [],
  };
}

/**
 * Generate a description for the product
 */
async function generateDescription(params: {
  title: string;
  brand?: string;
  model?: string;
  imageDescription?: string;
  additionalInfo?: string;
}): Promise<string> {
  const { title, brand, model, imageDescription, additionalInfo } = params;

  const prompt = `Crie uma descrição de produto para o Mercado Livre.

Produto: ${title}
${brand ? `Marca: ${brand}` : ''}
${model ? `Modelo: ${model}` : ''}
${imageDescription ? `Descrição visual: ${imageDescription}` : ''}
${additionalInfo ? `Informações adicionais: ${additionalInfo}` : ''}

Regras:
1. Use linguagem clara e objetiva
2. Liste os principais benefícios e características
3. Inclua especificações técnicas quando relevante
4. Mencione o que está incluso no pacote
5. Adicione informações de garantia se aplicável
6. NÃO use emojis
7. NÃO faça promessas exageradas
8. Máximo 500 caracteres`;

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 500,
  });

  return response.choices[0]?.message?.content || '';
}

/**
 * Suggest a specific field value
 */
export async function suggestField(
  field: 'title' | 'description' | 'price',
  context: {
    currentDraft: Partial<ListingDraft>;
    userRequest?: string;
    imageUrl?: string;
  }
): Promise<{
  value: string | number;
  reasoning: string;
  alternatives?: (string | number)[];
}> {
  const { currentDraft, userRequest, imageUrl } = context;

  switch (field) {
    case 'title': {
      const prompt = `Sugira um título para anúncio no Mercado Livre.

Contexto atual:
- Categoria: ${currentDraft.categoryName || 'Não definida'}
- Descrição: ${currentDraft.description?.slice(0, 200) || 'Não definida'}
${userRequest ? `Pedido do usuário: ${userRequest}` : ''}

Regras:
1. Máximo 60 caracteres
2. Inclua palavras-chave relevantes
3. Seja específico (marca, modelo, capacidade)
4. NÃO use caracteres especiais
5. NÃO use caixa alta desnecessária

Responda em JSON: { "title": "...", "reasoning": "...", "alternatives": ["...", "..."] }`;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 200,
        response_format: { type: 'json_object' },
      });

      const result = JSON.parse(response.choices[0]?.message?.content || '{}');
      return {
        value: result.title || '',
        reasoning: result.reasoning || '',
        alternatives: result.alternatives || [],
      };
    }

    case 'description': {
      const description = await generateDescription({
        title: currentDraft.title || '',
        additionalInfo: userRequest,
      });

      return {
        value: description,
        reasoning: 'Descrição gerada com base no título e informações do produto',
      };
    }

    case 'price': {
      if (!currentDraft.title) {
        return {
          value: 0,
          reasoning: 'Defina o título primeiro para sugerir um preço',
        };
      }

      try {
        const competitors = await searchProducts(currentDraft.title, {
          category: currentDraft.categoryId,
          limit: 20,
        });

        const avg = competitors.priceRange.avg;
        const suggested = Math.round(avg * 0.95 * 100) / 100;

        return {
          value: suggested,
          reasoning: `Baseado em ${competitors.total} anúncios similares. Média: R$ ${avg.toFixed(2)}`,
          alternatives: [
            Math.round(avg * 0.90 * 100) / 100,
            Math.round(avg * 100) / 100,
            Math.round(avg * 1.10 * 100) / 100,
          ],
        };
      } catch {
        return {
          value: 0,
          reasoning: 'Não foi possível analisar concorrentes',
        };
      }
    }

    default:
      return {
        value: '',
        reasoning: 'Campo não suportado',
      };
  }
}

/**
 * Validate a complete listing draft
 */
export async function validateListingDraft(
  draft: ListingDraft
): Promise<{
  valid: boolean;
  errors: Array<{ field: string; message: string }>;
  warnings: Array<{ field: string; message: string }>;
  suggestions: string[];
}> {
  const errors: Array<{ field: string; message: string }> = [];
  const warnings: Array<{ field: string; message: string }> = [];
  const suggestions: string[] = [];

  // Local validations
  if (!draft.title || draft.title.length < 10) {
    errors.push({ field: 'title', message: 'Título muito curto (mínimo 10 caracteres)' });
  }
  if (draft.title && draft.title.length > 60) {
    errors.push({ field: 'title', message: 'Título muito longo (máximo 60 caracteres)' });
  }

  if (!draft.categoryId) {
    errors.push({ field: 'categoryId', message: 'Categoria é obrigatória' });
  }

  if (!draft.price || draft.price <= 0) {
    errors.push({ field: 'price', message: 'Preço deve ser maior que zero' });
  }

  if (!draft.pictures || draft.pictures.length === 0) {
    errors.push({ field: 'pictures', message: 'Pelo menos uma imagem é obrigatória' });
  } else if (draft.pictures.length < 3) {
    warnings.push({ field: 'pictures', message: 'Recomendado ter pelo menos 6 imagens' });
  }

  if (!draft.availableQuantity || draft.availableQuantity <= 0) {
    errors.push({ field: 'availableQuantity', message: 'Quantidade deve ser maior que zero' });
  }

  if (!draft.description || draft.description.length < 50) {
    warnings.push({ field: 'description', message: 'Descrição muito curta' });
  }

  if (!draft.shipping?.freeShipping) {
    suggestions.push('Ativar frete grátis pode aumentar as vendas');
  }

  // ML API validation if we have required fields
  if (draft.title && draft.categoryId && draft.price > 0 && draft.pictures?.length > 0) {
    try {
      const mlValidation = await validateListing({
        title: draft.title,
        category_id: draft.categoryId,
        price: draft.price,
        currency_id: 'BRL',
        available_quantity: draft.availableQuantity || 1,
        pictures: draft.pictures.map(url => ({ source: url })),
        attributes: draft.attributes?.map(a => ({
          id: a.id,
          value_id: a.valueId,
          value_name: a.valueName,
        })),
        description: draft.description ? { plain_text: draft.description } : undefined,
        shipping: draft.shipping ? {
          mode: draft.shipping.mode,
          free_shipping: draft.shipping.freeShipping,
          dimensions: draft.shipping.dimensions,
        } : undefined,
      });

      mlValidation.errors.forEach(e => {
        errors.push({ field: e.path, message: e.message });
      });

      mlValidation.warnings.forEach(w => {
        warnings.push({ field: w.path, message: w.message });
      });
    } catch (error: any) {
      warnings.push({ field: 'api', message: `Não foi possível validar no ML: ${error.message}` });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    suggestions,
  };
}

/**
 * Convert draft to ML API format
 */
export function draftToMLFormat(draft: ListingDraft): CreateListingData {
  return {
    title: draft.title,
    category_id: draft.categoryId,
    price: draft.price,
    currency_id: 'BRL',
    available_quantity: draft.availableQuantity,
    condition: draft.condition,
    listing_type_id: 'gold_special',
    description: draft.description ? { plain_text: draft.description } : undefined,
    pictures: draft.pictures.map(url => ({ source: url })),
    attributes: draft.attributes.map(a => ({
      id: a.id,
      value_id: a.valueId,
      value_name: a.valueName,
    })),
    variations: draft.variations?.map(v => ({
      attribute_combinations: v.attributeCombinations.map(ac => ({
        id: ac.id,
        value_id: ac.valueId,
        value_name: ac.valueName,
      })),
      price: v.price,
      available_quantity: v.availableQuantity,
      picture_ids: v.pictureIds,
    })),
    shipping: {
      mode: draft.shipping.mode,
      free_shipping: draft.shipping.freeShipping,
      dimensions: draft.shipping.dimensions,
    },
    sale_terms: draft.saleTerms?.map(st => ({
      id: st.id,
      value_name: st.valueName,
    })),
  };
}

/**
 * Get required and optional attributes for a category
 */
export async function getAttributesForCategory(categoryId: string): Promise<{
  required: CategoryAttribute[];
  optional: CategoryAttribute[];
  variations: CategoryAttribute[];
}> {
  const attrs = await getCategoryAttributes(categoryId);
  return {
    required: attrs.required,
    optional: attrs.optional,
    variations: attrs.variations,
  };
}
