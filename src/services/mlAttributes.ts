/**
 * Mercado Livre Attributes Service
 * Handles category attributes and variations
 */
import { getValidToken } from './mlAuth';

const ML_API_URL = 'https://api.mercadolibre.com';

async function mlFetch<T>(endpoint: string): Promise<T> {
  const token = await getValidToken();

  const response = await fetch(`${ML_API_URL}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw new Error(`ML API Error: ${response.status}`);
  }

  return response.json();
}

export interface CategoryAttribute {
  id: string;
  name: string;
  value_type: string;
  tags: {
    required?: boolean;
    allow_variations?: boolean;
    hidden?: boolean;
    read_only?: boolean;
    catalog_required?: boolean;
  };
  values?: Array<{
    id: string;
    name: string;
  }>;
  allowed_units?: Array<{
    id: string;
    name: string;
  }>;
  hint?: string;
  default_unit?: string;
}

export interface CategoryAttributes {
  required: CategoryAttribute[];
  optional: CategoryAttribute[];
  variations: CategoryAttribute[];
  saleTerms: SaleTermAttribute[];
}

export interface SaleTermAttribute {
  id: string;
  name: string;
  value_type: string;
  values?: Array<{
    id: string;
    name: string;
  }>;
}

/**
 * Get all attributes for a category
 */
export async function getCategoryAttributes(categoryId: string): Promise<CategoryAttributes> {
  const response = await mlFetch<CategoryAttribute[]>(
    `/categories/${categoryId}/attributes`
  );

  const required: CategoryAttribute[] = [];
  const optional: CategoryAttribute[] = [];
  const variations: CategoryAttribute[] = [];

  for (const attr of response) {
    // Skip hidden or read-only
    if (attr.tags?.hidden || attr.tags?.read_only) continue;

    // Check if it's a variation attribute
    if (attr.tags?.allow_variations) {
      variations.push(attr);
    }

    // Categorize by required/optional
    if (attr.tags?.required || attr.tags?.catalog_required) {
      required.push(attr);
    } else {
      optional.push(attr);
    }
  }

  // Get sale terms
  const saleTerms = await getSaleTerms(categoryId);

  return {
    required,
    optional,
    variations,
    saleTerms,
  };
}

/**
 * Get sale terms (warranty, etc) for a category
 */
async function getSaleTerms(categoryId: string): Promise<SaleTermAttribute[]> {
  try {
    const response = await mlFetch<SaleTermAttribute[]>(
      `/categories/${categoryId}/sale_terms`
    );
    return response;
  } catch {
    return [];
  }
}

/**
 * Get valid values for an attribute
 */
export async function getAttributeValues(
  categoryId: string,
  attributeId: string
): Promise<Array<{ id: string; name: string }>> {
  const attrs = await mlFetch<CategoryAttribute[]>(
    `/categories/${categoryId}/attributes`
  );

  const attr = attrs.find(a => a.id === attributeId);
  return attr?.values || [];
}

/**
 * Suggest attributes based on title/description using ML's AI
 */
export async function suggestAttributes(
  categoryId: string,
  title: string,
  description?: string
): Promise<Array<{ id: string; value_name: string; confidence: number }>> {
  try {
    // Use ML's attribute prediction
    const response = await mlFetch<{
      attributes: Array<{
        id: string;
        values: Array<{
          id: string;
          name: string;
        }>;
      }>;
    }>(`/domains/${categoryId}/technical_specs/search?q=${encodeURIComponent(title)}`);

    return response.attributes?.map(attr => ({
      id: attr.id,
      value_name: attr.values?.[0]?.name || '',
      confidence: 0.8,
    })) || [];
  } catch {
    return [];
  }
}

/**
 * Get variation attributes for a category (colors, sizes, etc)
 */
export async function getVariationAttributes(
  categoryId: string
): Promise<CategoryAttribute[]> {
  const attrs = await mlFetch<CategoryAttribute[]>(
    `/categories/${categoryId}/attributes`
  );

  return attrs.filter(a => a.tags?.allow_variations);
}

/**
 * Generate all possible variation combinations
 */
export function generateVariationCombinations(
  attributes: Array<{
    id: string;
    values: Array<{ id: string; name: string }>;
  }>
): Array<Array<{ id: string; valueId: string; valueName: string }>> {
  if (attributes.length === 0) return [];
  if (attributes.length === 1) {
    return attributes[0].values.map(v => [{
      id: attributes[0].id,
      valueId: v.id,
      valueName: v.name,
    }]);
  }

  const [first, ...rest] = attributes;
  const restCombinations = generateVariationCombinations(rest);

  const combinations: Array<Array<{ id: string; valueId: string; valueName: string }>> = [];

  for (const value of first.values) {
    for (const restCombo of restCombinations) {
      combinations.push([
        { id: first.id, valueId: value.id, valueName: value.name },
        ...restCombo,
      ]);
    }
  }

  return combinations;
}

/**
 * Common attributes shortcuts
 */
export const COMMON_ATTRIBUTES = {
  // Brand
  BRAND: 'BRAND',
  // Model
  MODEL: 'MODEL',
  // Color
  COLOR: 'COLOR',
  MAIN_COLOR: 'MAIN_COLOR',
  // Size
  SIZE: 'SIZE',
  // Material
  MATERIAL: 'MATERIAL',
  // EAN/Barcode
  GTIN: 'GTIN',
  EAN: 'EAN',
  // Warranty
  WARRANTY_TYPE: 'WARRANTY_TYPE',
  WARRANTY_TIME: 'WARRANTY_TIME',
  // Weight/Dimensions
  WEIGHT: 'WEIGHT',
  HEIGHT: 'HEIGHT',
  WIDTH: 'WIDTH',
  LENGTH: 'LENGTH',
};

/**
 * Format variation for ML API
 */
export function formatVariation(
  attributeCombinations: Array<{ id: string; valueId?: string; valueName: string }>,
  price: number,
  quantity: number,
  pictureIds: string[] = [],
  additionalAttributes: Array<{ id: string; valueName: string }> = []
): {
  attribute_combinations: Array<{ id: string; value_id?: string; value_name: string }>;
  price: number;
  available_quantity: number;
  picture_ids: string[];
  attributes?: Array<{ id: string; value_name: string }>;
} {
  return {
    attribute_combinations: attributeCombinations.map(ac => ({
      id: ac.id,
      value_id: ac.valueId,
      value_name: ac.valueName,
    })),
    price,
    available_quantity: quantity,
    picture_ids: pictureIds,
    attributes: additionalAttributes.length > 0 ? additionalAttributes.map(a => ({
      id: a.id,
      value_name: a.valueName,
    })) : undefined,
  };
}
