/**
 * Mercado Livre API Service
 */
import { getValidToken } from './mlAuth';

const ML_API_URL = 'https://api.mercadolibre.com';

interface MLApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: Record<string, unknown>;
  params?: Record<string, string>;
}

async function mlFetch<T>(endpoint: string, options: MLApiOptions = {}): Promise<T> {
  const token = await getValidToken();

  if (!token) {
    throw new Error('Não conectado ao Mercado Livre');
  }

  const { method = 'GET', body, params } = options;

  let url = `${ML_API_URL}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams(params);
    url += `?${searchParams.toString()}`;
  }

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `ML API Error: ${response.status}`);
  }

  return response.json();
}

// ==================== PROFILE ====================

export interface SellerProfile {
  id: string;
  nickname: string;
  level: string;
  levelId: string;
  reputation: number;
  totalSales: number;
  canceledSales: number;
  claimsRate: number;
  delayedRate: number;
  registrationDate: string;
  accountAge: number;
  permalink: string;
  profilePicture?: string;
}

export async function getSellerProfile(): Promise<SellerProfile> {
  const profile = await mlFetch<any>('/users/me');

  const registrationDate = new Date(profile.registration_date);
  const accountAge = Math.floor((Date.now() - registrationDate.getTime()) / (1000 * 60 * 60 * 24));

  const transactions = profile.seller_reputation?.transactions;
  let reputation = 100;
  if (transactions && transactions.total > 0) {
    reputation = Math.round((transactions.ratings.positive / transactions.total) * 100);
  }

  const metrics = profile.seller_reputation?.metrics || {};

  return {
    id: String(profile.id),
    nickname: profile.nickname,
    level: mapLevelName(profile.seller_reputation?.level_id),
    levelId: profile.seller_reputation?.level_id || 'unknown',
    reputation,
    totalSales: transactions?.completed || 0,
    canceledSales: transactions?.canceled || 0,
    claimsRate: metrics.claims?.rate || 0,
    delayedRate: metrics.delayed_handling_time?.rate || 0,
    registrationDate: profile.registration_date,
    accountAge,
    permalink: profile.permalink,
    profilePicture: profile.logo || undefined,
  };
}

// ==================== LISTINGS ====================

export interface MLListing {
  id: string;
  title: string;
  price: number;
  currency_id: string;
  available_quantity: number;
  sold_quantity: number;
  status: string;
  condition: string;
  category_id: string;
  thumbnail: string;
  pictures: Array<{ id: string; url: string; secure_url: string }>;
  permalink: string;
  shipping: {
    mode: string;
    free_shipping: boolean;
    local_pick_up: boolean;
  };
  attributes: Array<{
    id: string;
    name: string;
    value_name: string;
  }>;
  variations?: Array<{
    id: number;
    price: number;
    available_quantity: number;
    sold_quantity: number;
    attribute_combinations: Array<{
      id: string;
      name: string;
      value_id: string;
      value_name: string;
    }>;
    picture_ids: string[];
  }>;
  video_id?: string;
  date_created: string;
  last_updated: string;
}

export interface ListingFilters {
  status?: 'active' | 'paused' | 'closed';
  offset?: number;
  limit?: number;
}

export async function getListings(filters: ListingFilters = {}): Promise<{
  listings: MLListing[];
  total: number;
  offset: number;
  limit: number;
}> {
  const profile = await mlFetch<{ id: number }>('/users/me');
  const userId = profile.id;

  const params: Record<string, string> = {
    offset: String(filters.offset || 0),
    limit: String(filters.limit || 50),
  };

  if (filters.status) {
    params.status = filters.status;
  }

  const response = await mlFetch<{
    seller_id: string;
    results: string[];
    paging: { total: number; offset: number; limit: number };
  }>(`/users/${userId}/items/search`, { params });

  // Fetch details for each item
  const listings: MLListing[] = [];

  if (response.results.length > 0) {
    // Batch fetch (max 20 at a time)
    const batches = [];
    for (let i = 0; i < response.results.length; i += 20) {
      batches.push(response.results.slice(i, i + 20));
    }

    for (const batch of batches) {
      const items = await mlFetch<MLListing[]>(`/items`, {
        params: { ids: batch.join(',') },
      });
      listings.push(...items);
    }
  }

  return {
    listings,
    total: response.paging.total,
    offset: response.paging.offset,
    limit: response.paging.limit,
  };
}

export async function getListing(id: string): Promise<MLListing> {
  return mlFetch<MLListing>(`/items/${id}`);
}

export async function getListingDescription(id: string): Promise<string> {
  const response = await mlFetch<{ plain_text: string }>(`/items/${id}/description`);
  return response.plain_text;
}

export interface CreateListingData {
  title: string;
  category_id: string;
  price: number;
  currency_id?: string;
  available_quantity: number;
  buying_mode?: string;
  condition?: string;
  listing_type_id?: string;
  description?: { plain_text: string };
  pictures?: Array<{ source: string }>;
  attributes?: Array<{
    id: string;
    value_id?: string;
    value_name?: string;
  }>;
  variations?: Array<{
    attribute_combinations: Array<{
      id: string;
      value_id?: string;
      value_name: string;
    }>;
    price: number;
    available_quantity: number;
    picture_ids?: string[];
    attributes?: Array<{
      id: string;
      value_name: string;
    }>;
  }>;
  shipping?: {
    mode?: string;
    local_pick_up?: boolean;
    free_shipping?: boolean;
    dimensions?: {
      height: number;
      width: number;
      length: number;
      weight: number;
    };
  };
  sale_terms?: Array<{
    id: string;
    value_name: string;
  }>;
  video_id?: string;
}

export async function createListing(data: CreateListingData): Promise<MLListing> {
  const listing: any = {
    title: data.title,
    category_id: data.category_id,
    price: data.price,
    currency_id: data.currency_id || 'BRL',
    available_quantity: data.available_quantity,
    buying_mode: data.buying_mode || 'buy_it_now',
    condition: data.condition || 'new',
    listing_type_id: data.listing_type_id || 'gold_special',
  };

  if (data.description) {
    listing.description = data.description;
  }
  if (data.pictures) {
    listing.pictures = data.pictures;
  }
  if (data.attributes) {
    listing.attributes = data.attributes;
  }
  if (data.variations) {
    listing.variations = data.variations;
  }
  if (data.shipping) {
    listing.shipping = data.shipping;
  }
  if (data.sale_terms) {
    listing.sale_terms = data.sale_terms;
  }
  if (data.video_id) {
    listing.video_id = data.video_id;
  }

  return mlFetch<MLListing>('/items', { method: 'POST', body: listing });
}

export async function updateListing(
  id: string,
  data: Partial<CreateListingData>
): Promise<MLListing> {
  return mlFetch<MLListing>(`/items/${id}`, { method: 'PUT', body: data as any });
}

export async function pauseListing(id: string): Promise<MLListing> {
  return mlFetch<MLListing>(`/items/${id}`, {
    method: 'PUT',
    body: { status: 'paused' },
  });
}

export async function activateListing(id: string): Promise<MLListing> {
  return mlFetch<MLListing>(`/items/${id}`, {
    method: 'PUT',
    body: { status: 'active' },
  });
}

export async function closeListing(id: string): Promise<MLListing> {
  return mlFetch<MLListing>(`/items/${id}`, {
    method: 'PUT',
    body: { status: 'closed' },
  });
}

// ==================== SEARCH ====================

export interface SearchFilters {
  category?: string;
  priceMin?: number;
  priceMax?: number;
  condition?: 'new' | 'used';
  shipping?: 'mercadoenvios' | 'free';
  sort?: 'relevance' | 'price_asc' | 'price_desc';
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  id: string;
  title: string;
  price: number;
  currency_id: string;
  available_quantity: number;
  sold_quantity: number;
  condition: string;
  thumbnail: string;
  permalink: string;
  shipping: {
    free_shipping: boolean;
  };
  seller: {
    id: number;
    nickname: string;
  };
  attributes: Array<{
    id: string;
    name: string;
    value_name: string;
  }>;
}

export async function searchProducts(
  query: string,
  filters: SearchFilters = {}
): Promise<{
  results: SearchResult[];
  total: number;
  priceRange: { min: number; max: number; avg: number };
}> {
  const params: Record<string, string> = {
    q: query,
    limit: String(filters.limit || 50),
    offset: String(filters.offset || 0),
  };

  if (filters.category) params.category = filters.category;
  if (filters.priceMin) params.price_min = String(filters.priceMin);
  if (filters.priceMax) params.price_max = String(filters.priceMax);
  if (filters.condition) params.condition = filters.condition;
  if (filters.shipping === 'free') params.shipping = 'free';

  const sortMap = {
    relevance: 'relevance',
    price_asc: 'price_asc',
    price_desc: 'price_desc',
  };
  if (filters.sort) params.sort = sortMap[filters.sort];

  // Public search - no auth required
  const searchParams = new URLSearchParams(params);
  const url = `${ML_API_URL}/sites/MLB/search?${searchParams.toString()}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`ML Search Error: ${res.status}`);
  }

  const response = await res.json() as {
    results: SearchResult[];
    paging: { total: number };
  };

  // Calculate price stats
  const prices = response.results.map(r => r.price).filter(p => p > 0);
  const priceRange = {
    min: prices.length > 0 ? Math.min(...prices) : 0,
    max: prices.length > 0 ? Math.max(...prices) : 0,
    avg: prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0,
  };

  return {
    results: response.results,
    total: response.paging.total,
    priceRange,
  };
}

// ==================== CATEGORIES ====================

export interface Category {
  id: string;
  name: string;
  path_from_root?: Array<{ id: string; name: string }>;
  children_categories?: Category[];
  attribute_types?: string;
  settings?: {
    listing_allowed: boolean;
    buying_modes: string[];
  };
}

export async function getCategory(categoryId: string): Promise<Category> {
  // Public endpoint - no auth required
  const res = await fetch(`${ML_API_URL}/categories/${categoryId}`);
  if (!res.ok) {
    throw new Error(`ML Category Error: ${res.status}`);
  }
  return res.json();
}

export async function predictCategory(title: string): Promise<{
  id: string;
  name: string;
  probability: number;
  path: Array<{ id: string; name: string }>;
}[]> {
  // Public endpoint - no auth required
  const params = new URLSearchParams({ q: title });
  const res = await fetch(`${ML_API_URL}/sites/MLB/domain_discovery/search?${params}`);

  if (!res.ok) {
    throw new Error(`ML Category Prediction Error: ${res.status}`);
  }

  const response = await res.json() as Array<{
    id: string;
    name: string;
    probability: number;
    path_from_root: Array<{ id: string; name: string }>;
  }>;

  return response.map(cat => ({
    id: cat.id,
    name: cat.name,
    probability: cat.probability,
    path: cat.path_from_root,
  }));
}

// ==================== METRICS ====================

export interface ListingMetrics {
  visits: {
    total: number;
    lastWeek: number;
    lastMonth: number;
  };
  questions: {
    total: number;
    unanswered: number;
  };
  sales: {
    total: number;
    lastWeek: number;
    lastMonth: number;
  };
  conversion: number;
}

export async function getListingMetrics(listingId: string): Promise<ListingMetrics> {
  // Get visits
  const visits = await mlFetch<{
    total_visits: number;
    visits_detail: Array<{ date: string; total: number }>;
  }>(`/items/${listingId}/visits/time_window`, {
    params: { last: '30', unit: 'day' },
  }).catch(() => ({ total_visits: 0, visits_detail: [] }));

  // Get questions
  const questions = await mlFetch<{
    total: number;
    questions: Array<{ status: string }>;
  }>(`/questions/search`, {
    params: { item: listingId, limit: '50' },
  }).catch(() => ({ total: 0, questions: [] }));

  // Get orders (sales)
  const orders = await mlFetch<{
    results: Array<{ status: string; date_created: string }>;
    paging: { total: number };
  }>(`/orders/search`, {
    params: { 'order.item.item_id': listingId, limit: '50' },
  }).catch(() => ({ results: [], paging: { total: 0 } }));

  const now = new Date();
  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const lastMonth = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // Calculate weekly/monthly visits
  let visitsLastWeek = 0;
  let visitsLastMonth = 0;
  visits.visits_detail?.forEach(v => {
    const date = new Date(v.date);
    if (date >= lastWeek) visitsLastWeek += v.total;
    if (date >= lastMonth) visitsLastMonth += v.total;
  });

  // Calculate weekly/monthly sales
  let salesLastWeek = 0;
  let salesLastMonth = 0;
  orders.results?.forEach(o => {
    const date = new Date(o.date_created);
    if (o.status === 'paid') {
      if (date >= lastWeek) salesLastWeek++;
      if (date >= lastMonth) salesLastMonth++;
    }
  });

  const unansweredQuestions = questions.questions?.filter(
    q => q.status === 'UNANSWERED'
  ).length || 0;

  const totalVisits = visits.total_visits || 0;
  const totalSales = orders.paging?.total || 0;
  const conversion = totalVisits > 0 ? (totalSales / totalVisits) * 100 : 0;

  return {
    visits: {
      total: totalVisits,
      lastWeek: visitsLastWeek,
      lastMonth: visitsLastMonth,
    },
    questions: {
      total: questions.total || 0,
      unanswered: unansweredQuestions,
    },
    sales: {
      total: totalSales,
      lastWeek: salesLastWeek,
      lastMonth: salesLastMonth,
    },
    conversion: Math.round(conversion * 100) / 100,
  };
}

// ==================== VALIDATE ====================

export async function validateListing(data: CreateListingData): Promise<{
  valid: boolean;
  errors: Array<{ code: string; message: string; path: string }>;
  warnings: Array<{ code: string; message: string; path: string }>;
}> {
  try {
    // ML doesn't have a direct validate endpoint, so we'll use a workaround
    // by attempting to create and immediately catching validation errors
    const testData = { ...data };

    // Use category attributes endpoint to validate
    const categoryAttrs = await mlFetch<{
      attributes: Array<{
        id: string;
        name: string;
        tags: { required: boolean };
      }>;
    }>(`/categories/${data.category_id}/attributes`);

    const errors: Array<{ code: string; message: string; path: string }> = [];
    const warnings: Array<{ code: string; message: string; path: string }> = [];

    // Check required attributes
    const requiredAttrs = categoryAttrs.attributes
      .filter(a => a.tags?.required)
      .map(a => a.id);

    const providedAttrs = data.attributes?.map(a => a.id) || [];

    for (const reqAttr of requiredAttrs) {
      if (!providedAttrs.includes(reqAttr)) {
        const attr = categoryAttrs.attributes.find(a => a.id === reqAttr);
        errors.push({
          code: 'missing_required_attribute',
          message: `Atributo obrigatório: ${attr?.name || reqAttr}`,
          path: `attributes.${reqAttr}`,
        });
      }
    }

    // Check title length
    if (data.title.length > 60) {
      errors.push({
        code: 'title_too_long',
        message: 'Título deve ter no máximo 60 caracteres',
        path: 'title',
      });
    }

    // Check pictures
    if (!data.pictures || data.pictures.length === 0) {
      errors.push({
        code: 'no_pictures',
        message: 'Pelo menos uma imagem é obrigatória',
        path: 'pictures',
      });
    } else if (data.pictures.length < 3) {
      warnings.push({
        code: 'few_pictures',
        message: 'Recomendado ter pelo menos 6 imagens',
        path: 'pictures',
      });
    }

    // Check price
    if (data.price <= 0) {
      errors.push({
        code: 'invalid_price',
        message: 'Preço deve ser maior que zero',
        path: 'price',
      });
    }

    // Check quantity
    if (data.available_quantity <= 0) {
      errors.push({
        code: 'invalid_quantity',
        message: 'Quantidade deve ser maior que zero',
        path: 'available_quantity',
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  } catch (error: any) {
    return {
      valid: false,
      errors: [{
        code: 'validation_error',
        message: error.message || 'Erro na validação',
        path: '',
      }],
      warnings: [],
    };
  }
}

// ==================== HELPERS ====================

function mapLevelName(levelId?: string): string {
  if (!levelId) return 'Novo';

  const levelMap: Record<string, string> = {
    '1_red': 'Novo',
    '2_orange': 'Bronze',
    '3_yellow': 'Prata',
    '4_light_green': 'Ouro',
    '5_green': 'Platina',
  };

  return levelMap[levelId] || 'Novo';
}
