'use client';

import { useState } from 'react';
import {
  Link,
  FileText,
  Loader2,
  Search,
  BookOpen,
  Youtube,
  CheckCircle,
  XCircle,
  AlertCircle,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';

type SourceType = 'text' | 'link';
type UrlType = 'course' | 'single' | 'unknown';

interface CoursePreview {
  title: string;
  totalLessons: number;
  modules: { name: string; lessons: { title: string; url: string }[] }[];
}

interface ProcessedLesson {
  title: string;
  url: string;
  status: 'success' | 'error' | 'duplicate';
  chunksCreated?: number;
  error?: string;
  youtubeUrl?: string;
}

interface ProcessResult {
  type: 'course' | 'single';
  courseTitle?: string;
  processed: ProcessedLesson[];
  summary: {
    success: number;
    duplicates: number;
    errors: number;
  };
}

interface SourceFormProps {
  onSuccess?: () => void;
}

export function SourceForm({ onSuccess }: SourceFormProps) {
  const [type, setType] = useState<SourceType>('link');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [coursePreview, setCoursePreview] = useState<CoursePreview | null>(null);
  const [urlType, setUrlType] = useState<UrlType>('unknown');
  const [processResult, setProcessResult] = useState<ProcessResult | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Analisa URL quando o usuário cola
  const analyzeUrl = async (inputUrl: string) => {
    if (!inputUrl.trim()) {
      setCoursePreview(null);
      setUrlType('unknown');
      return;
    }

    setAnalyzing(true);
    setError('');

    try {
      const response = await fetch(`/api/crawl?url=${encodeURIComponent(inputUrl)}`);
      const data = await response.json();

      if (data.type === 'course') {
        setUrlType('course');
        setCoursePreview({
          title: data.title,
          totalLessons: data.totalLessons,
          modules: data.modules,
        });
      } else {
        setUrlType('single');
        setCoursePreview(null);
      }
    } catch (err) {
      setUrlType('single');
      setCoursePreview(null);
    } finally {
      setAnalyzing(false);
    }
  };

  // Debounce na análise
  const handleUrlChange = (value: string) => {
    setUrl(value);
    setProcessResult(null);

    // Debounce
    const timeout = setTimeout(() => {
      if (value.includes('http')) {
        analyzeUrl(value);
      }
    }, 500);

    return () => clearTimeout(timeout);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setProcessResult(null);
    setLoading(true);

    try {
      if (type === 'text') {
        // Processa texto
        const response = await fetch('/api/sources', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'text', content, title }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error);

        setProcessResult({
          type: 'single',
          processed: [{
            title: data.source.title,
            url: '',
            status: 'success',
            chunksCreated: data.source.metadata?.chunksCount,
          }],
          summary: { success: 1, duplicates: 0, errors: 0 },
        });

      } else {
        // Processa link (pode ser curso ou página única)
        const response = await fetch('/api/crawl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error);

        setProcessResult(data);
      }

      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedUrl(text);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const resetForm = () => {
    setUrl('');
    setContent('');
    setTitle('');
    setCoursePreview(null);
    setProcessResult(null);
    setUrlType('unknown');
    setError('');
  };

  return (
    <div className="space-y-6">
      {/* Tipo de fonte */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setType('link'); resetForm(); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
            type === 'link'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:border-zinc-500'
          }`}
        >
          <Link size={18} />
          Link / Curso
        </button>
        <button
          type="button"
          onClick={() => { setType('text'); resetForm(); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors ${
            type === 'text'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:border-zinc-500'
          }`}
        >
          <FileText size={18} />
          Texto / Transcrição
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {type === 'link' ? (
          <>
            {/* URL Input */}
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-1">
                URL da Página ou Curso
              </label>
              <div className="relative">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  placeholder="https://vendedores.mercadolivre.com.br/guia/..."
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 pr-10"
                  required
                />
                {analyzing && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <Search size={18} className="animate-pulse text-blue-400" />
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Se for um curso do ML, vou detectar e importar todas as aulas automaticamente
              </p>
            </div>

            {/* Course Preview */}
            {coursePreview && urlType === 'course' && (
              <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg space-y-3">
                <div className="flex items-center gap-2 text-blue-400">
                  <BookOpen size={18} />
                  <span className="font-medium">Curso Detectado!</span>
                </div>
                <div>
                  <h3 className="text-white font-medium">{coursePreview.title}</h3>
                  <p className="text-sm text-zinc-400">
                    {coursePreview.totalLessons} aulas serão importadas
                  </p>
                </div>
                {coursePreview.modules[0]?.lessons.length > 0 && (
                  <div className="text-xs text-zinc-500">
                    Aulas encontradas: {coursePreview.modules[0].lessons.map(l => l.title).slice(0, 3).join(', ')}
                    {coursePreview.modules[0].lessons.length > 3 && '...'}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Título */}
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-1">
                Título
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Aula do Guru X sobre margens"
                className="w-full px-4 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Conteúdo */}
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-1">
                Conteúdo / Transcrição
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Cole aqui a transcrição do vídeo ou texto..."
                rows={8}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 resize-y"
                required
              />
            </div>
          </>
        )}

        {/* Erro */}
        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/50 rounded-lg text-red-400 text-sm flex items-center gap-2">
            <XCircle size={16} />
            {error}
          </div>
        )}

        {/* Submit */}
        {!processResult && (
          <button
            type="submit"
            disabled={loading || analyzing}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                {urlType === 'course' ? 'Importando curso...' : 'Processando...'}
              </>
            ) : (
              <>
                {urlType === 'course' ? `Importar ${coursePreview?.totalLessons || ''} Aulas` : 'Adicionar à Base'}
              </>
            )}
          </button>
        )}
      </form>

      {/* Resultado do Processamento */}
      {processResult && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="flex gap-3">
            {processResult.summary.success > 0 && (
              <div className="flex items-center gap-1 px-3 py-1 bg-green-500/20 text-green-400 rounded-full text-sm">
                <CheckCircle size={14} />
                {processResult.summary.success} importadas
              </div>
            )}
            {processResult.summary.duplicates > 0 && (
              <div className="flex items-center gap-1 px-3 py-1 bg-yellow-500/20 text-yellow-400 rounded-full text-sm">
                <AlertCircle size={14} />
                {processResult.summary.duplicates} duplicadas
              </div>
            )}
            {processResult.summary.errors > 0 && (
              <div className="flex items-center gap-1 px-3 py-1 bg-red-500/20 text-red-400 rounded-full text-sm">
                <XCircle size={14} />
                {processResult.summary.errors} erros
              </div>
            )}
          </div>

          {/* Lista de processados */}
          <div className="max-h-80 overflow-y-auto space-y-2">
            {processResult.processed.map((item, i) => (
              <div
                key={i}
                className={`p-3 rounded-lg border ${
                  item.status === 'success'
                    ? 'bg-green-500/5 border-green-500/30'
                    : item.status === 'duplicate'
                    ? 'bg-yellow-500/5 border-yellow-500/30'
                    : 'bg-red-500/5 border-red-500/30'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {item.status === 'success' && <CheckCircle size={14} className="text-green-400 flex-shrink-0" />}
                      {item.status === 'duplicate' && <AlertCircle size={14} className="text-yellow-400 flex-shrink-0" />}
                      {item.status === 'error' && <XCircle size={14} className="text-red-400 flex-shrink-0" />}
                      <span className="text-sm text-white truncate">{item.title}</span>
                    </div>
                    {item.chunksCreated && (
                      <span className="text-xs text-zinc-500 ml-6">{item.chunksCreated} chunks criados</span>
                    )}
                    {item.status === 'duplicate' && (
                      <span className="text-xs text-yellow-500 ml-6">Já existe na base</span>
                    )}
                    {item.error && (
                      <span className="text-xs text-red-400 ml-6">{item.error}</span>
                    )}
                  </div>

                  {/* Links */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors"
                        title="Abrir página"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                    {item.youtubeUrl && (
                      <>
                        <a
                          href={item.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-red-500 hover:text-red-400 transition-colors"
                          title="Ver no YouTube"
                        >
                          <Youtube size={14} />
                        </a>
                        <button
                          onClick={() => copyToClipboard(item.youtubeUrl!)}
                          className="p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors"
                          title="Copiar link do YouTube"
                        >
                          {copiedUrl === item.youtubeUrl ? (
                            <Check size={14} className="text-green-400" />
                          ) : (
                            <Copy size={14} />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Botão pra adicionar mais */}
          <button
            type="button"
            onClick={resetForm}
            className="w-full px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition-colors"
          >
            Adicionar mais conteúdo
          </button>
        </div>
      )}
    </div>
  );
}
