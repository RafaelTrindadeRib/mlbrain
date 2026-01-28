import axios from 'axios';
import * as cheerio from 'cheerio';
import puppeteer from 'puppeteer';

export interface CrawlResult {
  title: string;
  url: string;
  content: string;
  type: 'lesson' | 'article' | 'page';
  module?: string;
  order?: number;
  youtubeUrl?: string;
  youtubeId?: string;
}

export interface CourseStructure {
  title: string;
  url: string;
  totalLessons: number;
  modules: {
    name: string;
    lessons: { title: string; url: string }[];
  }[];
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
};

/**
 * Detecta se uma URL é de um curso do Mercado Livre
 */
export function isMercadoLivreCourse(url: string): boolean {
  return url.includes('vendedores.mercadolivre.com.br/guia/');
}

/**
 * Detecta se uma URL é de uma aula/nota do Mercado Livre
 */
export function isMercadoLivreLesson(url: string): boolean {
  return url.includes('vendedores.mercadolivre.com.br/nota/');
}

/**
 * Extrai a estrutura de um curso do ML usando Puppeteer (genérico para qualquer curso)
 */
export async function extractMLCourseStructure(courseUrl: string): Promise<CourseStructure> {
  let browser;

  try {
    // Lança o Puppeteer
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setUserAgent(HEADERS['User-Agent']);

    // Navega para a página do curso
    await page.goto(courseUrl, { waitUntil: 'networkidle2', timeout: 30000 });

    // Espera os módulos carregarem
    await page.waitForSelector('h1', { timeout: 10000 });

    // Extrai o título do curso
    const title = await page.evaluate(() => {
      const h1 = document.querySelector('main h1, h1');
      return h1?.textContent?.trim() || document.title.replace(' - Central de aprendizagem', '').trim();
    });

    // Conta quantos módulos tem na página (procura por headings com números)
    const moduleCount = await page.evaluate(() => {
      // Os módulos são identificados por headings "1", "2", "3", etc.
      const moduleHeadings = Array.from(document.querySelectorAll('h1')).filter(h =>
        /^\d+$/.test(h.textContent?.trim() || '')
      );
      return moduleHeadings.length;
    });

    const allLessons: { title: string; url: string; module: string }[] = [];

    // Clica em cada módulo para expandir e pegar os links
    for (let i = 0; i < moduleCount; i++) {
      // Clica no módulo (no heading do módulo, não no número)
      await page.evaluate((moduleIndex) => {
        const moduleHeadings = Array.from(document.querySelectorAll('h1')).filter(h =>
          /^\d+$/.test(h.textContent?.trim() || '')
        );

        if (moduleHeadings[moduleIndex]) {
          // O próximo h1 depois do número é o título do módulo - clica nele
          const numberHeading = moduleHeadings[moduleIndex];
          const parent = numberHeading.parentElement;
          if (parent) {
            (parent as HTMLElement).click();
          }
        }
      }, i);

      // Aguarda carregar
      await new Promise(r => setTimeout(r, 800));

      // Extrai o nome do módulo e os links das aulas
      const moduleData = await page.evaluate((moduleIndex) => {
        const moduleHeadings = Array.from(document.querySelectorAll('h1')).filter(h =>
          /^\d+$/.test(h.textContent?.trim() || '')
        );

        // Pega o título do módulo (próximo h1 após o número)
        let moduleName = '';
        const numberHeading = moduleHeadings[moduleIndex];
        if (numberHeading) {
          const nextH1 = numberHeading.parentElement?.querySelector('h1:not(:first-child)');
          if (nextH1 && nextH1 !== numberHeading) {
            moduleName = nextH1.textContent?.trim() || '';
          }
          // Se não encontrou, tenta o próximo irmão
          if (!moduleName) {
            let sibling = numberHeading.nextElementSibling;
            while (sibling) {
              if (sibling.tagName === 'H1') {
                moduleName = sibling.textContent?.trim() || '';
                break;
              }
              sibling = sibling.nextElementSibling;
            }
          }
        }

        // Pega todos os links de notas visíveis
        const notaLinks = Array.from(document.querySelectorAll('a[href*="/nota/"]'));
        const lessons = notaLinks.map(link => ({
          title: (link.textContent?.split('\n')[0]?.trim() || '').replace(/Menos de \d+ minutos?|De \d+ a \d+ minutos?/g, '').trim(),
          url: (link as HTMLAnchorElement).href,
        })).filter(l => l.title && l.url);

        return { moduleName, lessons };
      }, i);

      // Adiciona as aulas que ainda não foram adicionadas
      for (const lesson of moduleData.lessons) {
        const cleanUrl = lesson.url.split('?')[0];
        if (!allLessons.some(l => l.url.includes(cleanUrl))) {
          allLessons.push({
            ...lesson,
            module: moduleData.moduleName || `Módulo ${i + 1}`,
          });
        }
      }
    }

    // Agrupa por módulo
    const moduleMap = new Map<string, { title: string; url: string }[]>();
    for (const lesson of allLessons) {
      const existing = moduleMap.get(lesson.module) || [];
      existing.push({ title: lesson.title, url: lesson.url });
      moduleMap.set(lesson.module, existing);
    }

    const modules = Array.from(moduleMap.entries()).map(([name, lessons]) => ({
      name,
      lessons,
    }));

    return {
      title,
      url: courseUrl,
      totalLessons: allLessons.length,
      modules: modules.length > 0 ? modules : [{ name: title, lessons: allLessons }],
    };

  } catch (error) {
    console.error('Erro ao extrair estrutura com Puppeteer:', error);
    // Fallback para o método antigo se o Puppeteer falhar
    return extractMLCourseStructureFallback(courseUrl);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

/**
 * Fallback: tenta extrair estrutura sem Puppeteer
 */
async function extractMLCourseStructureFallback(courseUrl: string): Promise<CourseStructure> {
  const response = await axios.get(courseUrl, { headers: HEADERS, timeout: 30000 });
  const $ = cheerio.load(response.data);

  const title = $('h1').first().text().trim() ||
                $('title').text().replace(' - Central de aprendizagem', '').trim();

  const guideMatch = courseUrl.match(/guia\/([^/?]+)/);
  const guideSlug = guideMatch ? guideMatch[1] : '';

  const lessonLinks: { title: string; url: string }[] = [];

  $('a[href*="/nota/"]').each((_, el) => {
    const href = $(el).attr('href');
    const text = $(el).text().split('\n')[0].trim();
    if (href && text && !lessonLinks.some(l => l.url === href)) {
      lessonLinks.push({ title: text, url: href });
    }
  });

  // Se não encontrou links, tenta navegar pelas páginas
  if (lessonLinks.length < 3) {
    const discovered = await discoverMLLessons(courseUrl, guideSlug);
    for (const lesson of discovered) {
      if (!lessonLinks.some(l => l.url.includes(lesson.url.split('?')[0]))) {
        lessonLinks.push(lesson);
      }
    }
  }

  return {
    title,
    url: courseUrl,
    totalLessons: lessonLinks.length,
    modules: [{
      name: title,
      lessons: lessonLinks,
    }],
  };
}

/**
 * Descobre aulas de um curso do ML navegando pelas páginas
 */
async function discoverMLLessons(courseUrl: string, guideSlug: string): Promise<{ title: string; url: string }[]> {
  const lessons: { title: string; url: string }[] = [];
  const visited = new Set<string>();
  const toVisit = [courseUrl];

  const maxPages = 30;
  let pagesVisited = 0;

  while (toVisit.length > 0 && pagesVisited < maxPages) {
    const url = toVisit.shift()!;

    if (visited.has(url)) continue;
    visited.add(url);
    pagesVisited++;

    try {
      const response = await axios.get(url, { headers: HEADERS, timeout: 15000 });
      const $ = cheerio.load(response.data);

      $('a[href*="/nota/"]').each((_, el) => {
        const href = $(el).attr('href');
        const text = $(el).text().split('\n')[0].trim();

        if (href && text) {
          const cleanUrl = href.split('?')[0];
          if (!lessons.some(l => l.url.includes(cleanUrl))) {
            lessons.push({ title: text, url: href });
          }
          if (href.includes(guideSlug) && !visited.has(href)) {
            toVisit.push(href);
          }
        }
      });

      await new Promise(r => setTimeout(r, 300));

    } catch (error) {
      console.error(`Erro ao visitar ${url}:`, error);
    }
  }

  return lessons;
}

/**
 * Extrai ID do YouTube de uma URL
 */
function extractYoutubeId(url: string): string | null {
  const patterns = [
    /youtube\.com\/embed\/([^?&]+)/,
    /youtube\.com\/watch\?v=([^&]+)/,
    /youtu\.be\/([^?]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

/**
 * Extrai conteúdo de uma aula/nota do Mercado Livre
 */
export async function extractMLLessonContent(lessonUrl: string): Promise<CrawlResult> {
  const response = await axios.get(lessonUrl, { headers: HEADERS, timeout: 30000 });
  const $ = cheerio.load(response.data);

  let youtubeUrl: string | undefined;
  let youtubeId: string | undefined;

  $('iframe[src*="youtube"]').each((_, el) => {
    const src = $(el).attr('src');
    if (src) {
      youtubeId = extractYoutubeId(src) || undefined;
      if (youtubeId) {
        youtubeUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
      }
    }
  });

  $('a[href*="youtube.com"], a[href*="youtu.be"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !youtubeId) {
      youtubeId = extractYoutubeId(href) || undefined;
      if (youtubeId) {
        youtubeUrl = `https://www.youtube.com/watch?v=${youtubeId}`;
      }
    }
  });

  $('script, style, nav, header, footer, .cookie-banner, iframe').remove();

  const title = $('main h1').first().text().trim() ||
                $('h1').first().text().trim() ||
                $('title').text().replace(' - Central de aprendizagem', '').trim();

  const contentParts: string[] = [];

  $('main').find('p, h1, h2, h3, li').each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 10) {
      const tagName = el.tagName?.toLowerCase() || '';
      if (tagName.match(/^h[1-3]$/)) {
        contentParts.push(`\n## ${text}\n`);
      } else if (tagName === 'li') {
        contentParts.push(`• ${text}`);
      } else {
        contentParts.push(text);
      }
    }
  });

  const content = contentParts
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title,
    url: lessonUrl,
    content,
    type: 'lesson',
    youtubeUrl,
    youtubeId,
  };
}

/**
 * Crawl completo de um curso - retorna todas as aulas com conteúdo
 */
export async function crawlMLCourse(
  courseUrl: string,
  onProgress?: (current: number, total: number, lesson: string) => void
): Promise<CrawlResult[]> {
  const structure = await extractMLCourseStructure(courseUrl);
  const results: CrawlResult[] = [];

  let current = 0;
  const allLessons = structure.modules.flatMap(m =>
    m.lessons.map(l => ({ ...l, module: m.name }))
  );

  for (const lesson of allLessons) {
    current++;
    onProgress?.(current, allLessons.length, lesson.title);

    try {
      const content = await extractMLLessonContent(lesson.url);
      results.push({
        ...content,
        module: lesson.module,
        order: current,
      });

      await new Promise(r => setTimeout(r, 500));
    } catch (error) {
      console.error(`Erro ao extrair ${lesson.url}:`, error);
    }
  }

  return results;
}

/**
 * Detecta tipo de URL e retorna info
 */
export function detectUrlType(url: string): {
  type: 'ml-course' | 'ml-lesson' | 'webpage';
  canCrawlMultiple: boolean;
} {
  if (isMercadoLivreCourse(url)) {
    return { type: 'ml-course', canCrawlMultiple: true };
  }
  if (isMercadoLivreLesson(url)) {
    return { type: 'ml-lesson', canCrawlMultiple: false };
  }
  return { type: 'webpage', canCrawlMultiple: false };
}
