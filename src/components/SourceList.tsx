'use client';

import { useState, useEffect, useCallback } from 'react';
import { FileText, Link as LinkIcon, Trash2, RefreshCw, ExternalLink } from 'lucide-react';

interface Source {
  _id: string;
  type: 'text' | 'webpage' | 'video';
  title: string;
  url?: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  errorMessage?: string;
  createdAt: string;
  metadata?: {
    chunksCount?: number;
    totalTokens?: number;
  };
}

interface SourceListProps {
  refreshTrigger?: number;
}

export function SourceList({ refreshTrigger }: SourceListProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{ totalSources: number; totalChunks: number }>({ totalSources: 0, totalChunks: 0 });

  const fetchSources = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sources');
      const data = await response.json();
      setSources(data.sources || []);
      setStats(data.stats || { totalSources: 0, totalChunks: 0 });
    } catch (error) {
      console.error('Erro ao buscar fontes:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSources();
  }, [fetchSources, refreshTrigger]);

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja deletar esta fonte e todos os seus chunks?')) return;

    try {
      const response = await fetch(`/api/sources?id=${id}`, { method: 'DELETE' });
      if (response.ok) {
        fetchSources();
      }
    } catch (error) {
      console.error('Erro ao deletar:', error);
    }
  };

  const getStatusBadge = (status: Source['status']) => {
    const styles = {
      pending: 'bg-yellow-500/20 text-yellow-400',
      processing: 'bg-blue-500/20 text-blue-400',
      completed: 'bg-green-500/20 text-green-400',
      error: 'bg-red-500/20 text-red-400',
    };

    const labels = {
      pending: 'Pendente',
      processing: 'Processando',
      completed: 'Concluído',
      error: 'Erro',
    };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status]}`}>
        {labels[status]}
      </span>
    );
  };

  const getTypeIcon = (type: Source['type']) => {
    return type === 'webpage' ? <LinkIcon size={16} /> : <FileText size={16} />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <RefreshCw size={24} className="animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="flex gap-4 text-sm text-zinc-400">
        <span>{stats.totalSources} fontes</span>
        <span>•</span>
        <span>{stats.totalChunks} chunks</span>
      </div>

      {/* Lista */}
      {sources.length === 0 ? (
        <div className="text-center py-8 text-zinc-500">
          Nenhuma fonte adicionada ainda. Adicione transcrições ou links para começar.
        </div>
      ) : (
        <div className="space-y-2">
          {sources.map((source) => (
            <div
              key={source._id}
              className="flex items-center gap-4 p-4 bg-zinc-800/50 border border-zinc-700/50 rounded-lg hover:border-zinc-600 transition-colors"
            >
              {/* Ícone */}
              <div className="flex-shrink-0 text-zinc-400">
                {getTypeIcon(source.type)}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium text-white truncate">{source.title}</h3>
                  {getStatusBadge(source.status)}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
                  <span>{new Date(source.createdAt).toLocaleDateString('pt-BR')}</span>
                  {source.metadata?.chunksCount && (
                    <span>{source.metadata.chunksCount} chunks</span>
                  )}
                  {source.url && (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-blue-400 hover:text-blue-300"
                    >
                      <ExternalLink size={12} />
                      Link
                    </a>
                  )}
                </div>
                {source.errorMessage && (
                  <p className="mt-1 text-xs text-red-400">{source.errorMessage}</p>
                )}
              </div>

              {/* Ações */}
              <button
                onClick={() => handleDelete(source._id)}
                className="flex-shrink-0 p-2 text-zinc-500 hover:text-red-400 transition-colors"
                title="Deletar fonte"
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
