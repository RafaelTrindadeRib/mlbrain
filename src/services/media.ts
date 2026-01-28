/**
 * Media analysis service (Vision + Whisper)
 */
import OpenAI from 'openai';
import { costTracker, PRICING } from '@/lib/costs';
import { getFileBuffer, getPresignedUrl } from './s3';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Add GPT-4o Vision pricing
const VISION_PRICING = {
  'gpt-4o': {
    input: 2.50,
    output: 10.00,
  },
  'whisper-1': {
    perMinute: 0.006,
  },
};

export interface ImageAnalysis {
  description: string;
  suggestedTitle?: string;
  suggestedCategory?: string;
  detectedBrand?: string;
  detectedModel?: string;
  productCondition?: string;
  qualityIssues?: string[];
  suggestions?: string[];
  cost: number;
}

export interface TranscriptionResult {
  text: string;
  duration?: number;
  cost: number;
}

/**
 * Analyze an image using GPT-4o Vision
 */
export async function analyzeImage(
  imageUrl: string,
  context?: string
): Promise<ImageAnalysis> {
  const systemPrompt = `Você é um especialista em análise de produtos para o Mercado Livre.
Analise a imagem e forneça informações úteis para criar um anúncio de venda.

Responda em JSON com a seguinte estrutura:
{
  "description": "descrição detalhada do produto",
  "suggestedTitle": "título sugerido para o anúncio (máx 60 caracteres)",
  "suggestedCategory": "categoria sugerida no Mercado Livre",
  "detectedBrand": "marca identificada ou null",
  "detectedModel": "modelo identificado ou null",
  "productCondition": "novo, usado ou recondicionado",
  "qualityIssues": ["lista de problemas com a imagem para anúncio"],
  "suggestions": ["sugestões para melhorar a foto"]
}

Avalie se a imagem é adequada para um anúncio:
- Fundo limpo/branco?
- Boa iluminação?
- Produto centralizado?
- Alta resolução?`;

  const userPrompt = context
    ? `Analise esta imagem de produto. Contexto adicional: ${context}`
    : 'Analise esta imagem de produto para venda no Mercado Livre.';

  const response = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: userPrompt },
          { type: 'image_url', image_url: { url: imageUrl, detail: 'high' } },
        ],
      },
    ],
    max_tokens: 1000,
    response_format: { type: 'json_object' },
  });

  const usage = response.usage;
  const inputTokens = usage?.prompt_tokens || 0;
  const outputTokens = usage?.completion_tokens || 0;

  // Calculate cost
  const cost =
    (inputTokens / 1_000_000) * VISION_PRICING['gpt-4o'].input +
    (outputTokens / 1_000_000) * VISION_PRICING['gpt-4o'].output;

  const content = response.choices[0]?.message?.content || '{}';
  const analysis = JSON.parse(content);

  return {
    ...analysis,
    cost,
  };
}

/**
 * Analyze image for listing health check
 */
export async function analyzeListingImage(
  imageUrl: string
): Promise<{
  quality: 'good' | 'acceptable' | 'poor';
  issues: string[];
  resolution: string;
  hasWhiteBackground: boolean;
  isProductCentered: boolean;
  hasWatermark: boolean;
}> {
  const systemPrompt = `Analise esta imagem de anúncio do Mercado Livre.
Avalie a qualidade para uso em e-commerce.

Responda em JSON:
{
  "quality": "good" | "acceptable" | "poor",
  "issues": ["lista de problemas encontrados"],
  "resolution": "alta" | "média" | "baixa",
  "hasWhiteBackground": boolean,
  "isProductCentered": boolean,
  "hasWatermark": boolean
}`;

  const response = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Avalie esta imagem de anúncio.' },
          { type: 'image_url', image_url: { url: imageUrl, detail: 'low' } },
        ],
      },
    ],
    max_tokens: 500,
    response_format: { type: 'json_object' },
  });

  const content = response.choices[0]?.message?.content || '{}';
  return JSON.parse(content);
}

/**
 * Transcribe audio using Whisper
 */
export async function transcribeAudio(
  audioUrl: string,
  s3Key?: string
): Promise<TranscriptionResult> {
  let audioBuffer: Buffer;

  if (s3Key) {
    // Get from S3
    audioBuffer = await getFileBuffer(s3Key);
  } else {
    // Fetch from URL
    const response = await fetch(audioUrl);
    audioBuffer = Buffer.from(await response.arrayBuffer());
  }

  // Convert Buffer to Uint8Array for File constructor compatibility
  const file = new File([new Uint8Array(audioBuffer)], 'audio.mp3', { type: 'audio/mpeg' });

  const response = await openai.audio.transcriptions.create({
    file,
    model: 'whisper-1',
    language: 'pt',
    response_format: 'verbose_json',
  });

  const duration = response.duration || 0;
  const cost = (duration / 60) * VISION_PRICING['whisper-1'].perMinute;

  return {
    text: response.text,
    duration,
    cost,
  };
}

/**
 * Analyze multiple images for a listing
 */
export async function analyzeListingImages(
  imageUrls: string[]
): Promise<{
  overallQuality: 'good' | 'acceptable' | 'poor';
  imageCount: number;
  hasMainImage: boolean;
  issues: Array<{ index: number; issue: string }>;
  suggestions: string[];
}> {
  const analyses = await Promise.all(
    imageUrls.slice(0, 6).map(url => analyzeListingImage(url))
  );

  const issues: Array<{ index: number; issue: string }> = [];
  const suggestions: string[] = [];
  let poorCount = 0;
  let goodCount = 0;

  analyses.forEach((analysis, index) => {
    if (analysis.quality === 'poor') poorCount++;
    if (analysis.quality === 'good') goodCount++;

    analysis.issues.forEach(issue => {
      issues.push({ index, issue });
    });

    if (!analysis.hasWhiteBackground && index === 0) {
      suggestions.push('A imagem principal deve ter fundo branco');
    }
    if (analysis.hasWatermark) {
      suggestions.push(`Remova a marca d'água da imagem ${index + 1}`);
    }
  });

  if (imageUrls.length < 6) {
    suggestions.push(`Adicione mais ${6 - imageUrls.length} imagens (recomendado: 6+)`);
  }

  const overallQuality = poorCount > analyses.length / 2
    ? 'poor'
    : goodCount > analyses.length / 2
      ? 'good'
      : 'acceptable';

  return {
    overallQuality,
    imageCount: imageUrls.length,
    hasMainImage: analyses.length > 0 && analyses[0].quality !== 'poor',
    issues,
    suggestions,
  };
}
