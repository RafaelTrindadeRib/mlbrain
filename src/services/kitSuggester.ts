/**
 * Kit Suggester Service
 * Analyzes seller's listings and suggests product kits/bundles
 */
import { IListing } from '@/models/Listing';
import { searchProducts } from './mercadolivre';

export interface KitSuggestion {
  items: Array<{
    mlId: string;
    title: string;
    price: number;
    thumbnail: string;
  }>;
  suggestedName: string;
  suggestedPrice: number;
  originalTotalPrice: number;
  discountPercent: number;
  reasoning: string;
  estimatedIncrease: string;
  confidence: 'high' | 'medium' | 'low';
  category: string;
}

interface CompatibilityMap {
  [key: string]: string[];
}

// Common compatible product categories
const COMPATIBILITY_MAP: CompatibilityMap = {
  // Phone accessories
  'MLB1055': ['MLB1039', 'MLB1049', 'MLB1953'], // Cases -> chargers, cables, screen protectors
  'MLB1039': ['MLB1055', 'MLB1049', 'MLB1953'], // Chargers
  'MLB1049': ['MLB1055', 'MLB1039', 'MLB1953'], // Cables
  'MLB1953': ['MLB1055', 'MLB1039', 'MLB1049'], // Screen protectors

  // Computer accessories
  'MLB1712': ['MLB1713', 'MLB1714'], // Mouse -> keyboard, mousepad
  'MLB1713': ['MLB1712', 'MLB1714'], // Keyboard
  'MLB1714': ['MLB1712', 'MLB1713'], // Mousepad

  // Gaming
  'MLB1144': ['MLB186466', 'MLB1132'], // Games -> controllers, headsets
  'MLB186466': ['MLB1144', 'MLB1132'], // Controllers
  'MLB1132': ['MLB1144', 'MLB186466'], // Headsets
};

/**
 * Extract device/model compatibility from listing
 */
function extractCompatibility(listing: IListing): string[] {
  const compatibility: string[] = [];

  // Check title for common patterns
  const titleLower = listing.title.toLowerCase();

  // Phone models
  const phonePatterns = [
    /iphone\s*(\d+(\s*(pro|plus|max))*)/gi,
    /galaxy\s*(s\d+|a\d+|note\s*\d+)/gi,
    /redmi\s*(\w+\s*\d+)/gi,
    /moto\s*(g\d+|e\d+)/gi,
  ];

  for (const pattern of phonePatterns) {
    const matches = titleLower.match(pattern);
    if (matches) {
      compatibility.push(...matches.map(m => m.toLowerCase().replace(/\s+/g, ' ')));
    }
  }

  // Check attributes
  listing.attributes?.forEach(attr => {
    if (attr.id === 'COMPATIBLE_MODELS' || attr.id === 'MODEL') {
      if (attr.valueName) {
        compatibility.push(attr.valueName.toLowerCase());
      }
    }
  });

  return [...new Set(compatibility)];
}

/**
 * Find listings that are compatible/complementary
 */
function findCompatibleListings(
  listing: IListing,
  allListings: IListing[]
): IListing[] {
  const compatible: IListing[] = [];
  const listingCompatibility = extractCompatibility(listing);

  // Check category compatibility
  const compatibleCategories = COMPATIBILITY_MAP[listing.categoryId] || [];

  for (const other of allListings) {
    if (other.mlId === listing.mlId) continue;

    // Check category compatibility
    if (compatibleCategories.includes(other.categoryId)) {
      // Also check device compatibility
      const otherCompatibility = extractCompatibility(other);

      const hasCommonDevice = listingCompatibility.some(device =>
        otherCompatibility.some(otherDevice =>
          device.includes(otherDevice) || otherDevice.includes(device)
        )
      );

      if (hasCommonDevice || listingCompatibility.length === 0) {
        compatible.push(other);
      }
    }

    // Same category with different variations (e.g., case + screen protector both for iPhone)
    if (other.categoryId === listing.categoryId) {
      const otherCompatibility = extractCompatibility(other);
      const hasCommonDevice = listingCompatibility.some(device =>
        otherCompatibility.some(otherDevice =>
          device === otherDevice
        )
      );

      if (hasCommonDevice && listing.title !== other.title) {
        compatible.push(other);
      }
    }
  }

  return compatible;
}

/**
 * Calculate suggested kit price
 */
function calculateKitPrice(
  items: IListing[],
  discountPercent: number = 15
): { suggestedPrice: number; originalTotal: number } {
  const originalTotal = items.reduce((sum, item) => sum + item.price, 0);
  const discount = originalTotal * (discountPercent / 100);
  const suggestedPrice = Math.round((originalTotal - discount) * 100) / 100;

  return { suggestedPrice, originalTotal };
}

/**
 * Generate kit name
 */
function generateKitName(items: IListing[]): string {
  if (items.length === 0) return '';

  // Extract common device
  const allCompatibility = items.flatMap(item => extractCompatibility(item));
  const deviceCounts = new Map<string, number>();

  for (const device of allCompatibility) {
    deviceCounts.set(device, (deviceCounts.get(device) || 0) + 1);
  }

  let commonDevice = '';
  let maxCount = 0;
  for (const [device, count] of deviceCounts) {
    if (count > maxCount) {
      maxCount = count;
      commonDevice = device;
    }
  }

  // Get product types
  const productTypes = items.map(item => {
    const titleWords = item.title.split(' ').slice(0, 2).join(' ');
    return titleWords;
  });

  if (commonDevice) {
    return `Kit ${productTypes.join(' + ')} ${commonDevice}`.slice(0, 60);
  }

  return `Kit ${productTypes.join(' + ')}`.slice(0, 60);
}

/**
 * Main function: suggest kits based on seller's listings
 */
export async function suggestKits(
  listings: IListing[],
  options: {
    maxKits?: number;
    minDiscount?: number;
    maxDiscount?: number;
  } = {}
): Promise<KitSuggestion[]> {
  const { maxKits = 5, minDiscount = 10, maxDiscount = 25 } = options;
  const suggestions: KitSuggestion[] = [];
  const usedListings = new Set<string>();

  // Sort by sales/visits to prioritize popular items
  const sortedListings = [...listings].sort((a, b) => {
    const aScore = (a.metrics?.sales || 0) * 10 + (a.metrics?.visits || 0);
    const bScore = (b.metrics?.sales || 0) * 10 + (b.metrics?.visits || 0);
    return bScore - aScore;
  });

  for (const listing of sortedListings) {
    if (usedListings.has(listing.mlId)) continue;
    if (suggestions.length >= maxKits) break;

    const compatible = findCompatibleListings(listing, listings);

    if (compatible.length === 0) continue;

    // Find best pair/trio
    const kitItems = [listing];
    let bestMatch: IListing | null = null;
    let bestMatchScore = 0;

    for (const comp of compatible) {
      if (usedListings.has(comp.mlId)) continue;

      // Score based on price balance and popularity
      const priceRatio = Math.min(listing.price, comp.price) / Math.max(listing.price, comp.price);
      const popularityScore = (comp.metrics?.sales || 0) * 0.5 + (comp.metrics?.visits || 0) * 0.1;
      const score = priceRatio * 50 + popularityScore;

      if (score > bestMatchScore) {
        bestMatchScore = score;
        bestMatch = comp;
      }
    }

    if (!bestMatch) continue;

    kitItems.push(bestMatch);

    // Calculate discount based on item values
    const totalValue = kitItems.reduce((sum, item) => sum + item.price, 0);
    let discountPercent = minDiscount;

    if (totalValue > 200) {
      discountPercent = Math.min(maxDiscount, minDiscount + 5);
    }
    if (totalValue > 500) {
      discountPercent = Math.min(maxDiscount, minDiscount + 10);
    }

    const { suggestedPrice, originalTotal } = calculateKitPrice(kitItems, discountPercent);

    // Generate reasoning
    const compatibility = extractCompatibility(listing);
    let reasoning = '';

    if (compatibility.length > 0) {
      reasoning = `Produtos frequentemente comprados juntos para ${compatibility[0]}`;
    } else {
      reasoning = 'Produtos complementares que aumentam o valor percebido';
    }

    // Estimate increase
    let estimatedIncrease = '+20% ticket médio';
    if (kitItems.length > 2) {
      estimatedIncrease = '+35% ticket médio';
    }

    const suggestion: KitSuggestion = {
      items: kitItems.map(item => ({
        mlId: item.mlId,
        title: item.title,
        price: item.price,
        thumbnail: item.thumbnail,
      })),
      suggestedName: generateKitName(kitItems),
      suggestedPrice,
      originalTotalPrice: originalTotal,
      discountPercent,
      reasoning,
      estimatedIncrease,
      confidence: bestMatchScore > 30 ? 'high' : bestMatchScore > 15 ? 'medium' : 'low',
      category: listing.categoryId,
    };

    suggestions.push(suggestion);

    // Mark as used
    kitItems.forEach(item => usedListings.add(item.mlId));
  }

  return suggestions.sort((a, b) => {
    const confidenceOrder = { high: 0, medium: 1, low: 2 };
    return confidenceOrder[a.confidence] - confidenceOrder[b.confidence];
  });
}

/**
 * Check market for existing kits in category
 */
export async function analyzeKitMarket(
  categoryId: string,
  productName: string
): Promise<{
  hasExistingKits: boolean;
  kitCount: number;
  avgKitPrice: number;
  opportunity: 'high' | 'medium' | 'low';
}> {
  try {
    const results = await searchProducts(`kit ${productName}`, {
      category: categoryId,
      limit: 20,
    });

    const kitCount = results.total;
    const avgKitPrice = results.priceRange.avg;

    // Less kits = more opportunity
    let opportunity: 'high' | 'medium' | 'low' = 'medium';
    if (kitCount < 10) opportunity = 'high';
    if (kitCount > 50) opportunity = 'low';

    return {
      hasExistingKits: kitCount > 0,
      kitCount,
      avgKitPrice,
      opportunity,
    };
  } catch {
    return {
      hasExistingKits: false,
      kitCount: 0,
      avgKitPrice: 0,
      opportunity: 'medium',
    };
  }
}
