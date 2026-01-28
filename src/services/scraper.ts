import axios from 'axios';
import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';

export interface ScrapedContent {
  title: string;
  content: string;
  description?: string;
  url: string;
}

/**
 * Extrai texto limpo de uma página web
 */
export async function scrapeWebpage(url: string): Promise<ScrapedContent> {
  const response = await axios.get(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    },
    timeout: 30000,
  });

  const $ = cheerio.load(response.data);

  // Remove elementos desnecessários
  $('script, style, nav, header, footer, aside, .sidebar, .menu, .nav, .advertisement, .ads, iframe, noscript').remove();

  // Extrai título
  const title = $('title').text().trim() ||
    $('h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content') ||
    'Sem título';

  // Extrai descrição
  const description = $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    '';

  // Extrai conteúdo principal
  // Tenta encontrar o conteúdo principal
  const mainSelectors = [
    'main',
    'article',
    '[role="main"]',
    '.content',
    '.post-content',
    '.article-content',
    '.entry-content',
    '#content',
  ];

  let content = '';

  for (const selector of mainSelectors) {
    const element = $(selector);
    if (element.length > 0) {
      content = extractText($, element);
      if (content.length > 200) break;
    }
  }

  // Fallback: pega o body inteiro
  if (content.length < 200) {
    content = extractText($, $('body'));
  }

  return {
    title: cleanText(title),
    content: cleanText(content),
    description: cleanText(description),
    url,
  };
}

/**
 * Extrai texto de um elemento preservando estrutura básica
 */
function extractText($: cheerio.CheerioAPI, element: cheerio.Cheerio<AnyNode>): string {
  const blocks: string[] = [];

  element.find('h1, h2, h3, h4, h5, h6, p, li, td, th, div, span, blockquote').each((_, el) => {
    const $el = $(el);
    const tagName = el.tagName?.toLowerCase() || '';
    let text = $el.clone().children().remove().end().text().trim();

    if (!text) return;

    // Adiciona formatação baseada no elemento
    if (tagName.match(/^h[1-6]$/)) {
      text = `\n\n## ${text}\n`;
    } else if (tagName === 'li') {
      text = `• ${text}`;
    } else if (tagName === 'blockquote') {
      text = `> ${text}`;
    }

    if (text.length > 0) {
      blocks.push(text);
    }
  });

  return blocks.join('\n');
}

/**
 * Limpa texto removendo espaços extras e caracteres especiais
 */
function cleanText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\n\s*\n/g, '\n\n')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

/**
 * Verifica se URL é válida
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}
