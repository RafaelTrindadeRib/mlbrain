'use client';

import { useState, useEffect } from 'react';
import {
  MessageSquare,
  Plus,
  Search,
  ShoppingBag,
  Users,
  Loader2,
  X,
  ChevronRight,
} from 'lucide-react';

interface SessionSummary {
  id: string;
  type: 'general' | 'listing' | 'competitor' | 'listing-builder';
  title: string;
  messageCount: number;
  lastMessage?: string;
  lastMessageAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface SessionSidebarProps {
  currentSessionId?: string;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  className?: string;
}

const typeIcons = {
  general: MessageSquare,
  listing: ShoppingBag,
  competitor: Users,
  'listing-builder': Plus,
};

const typeLabels = {
  general: 'Geral',
  listing: 'Anúncio',
  competitor: 'Análise',
  'listing-builder': 'Novo Anúncio',
};

export function SessionSidebar({
  currentSessionId,
  onSelectSession,
  onNewSession,
  className = '',
}: SessionSidebarProps) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sessions?limit=20');
      const data = await response.json();
      setSessions(data.sessions || []);
    } catch (error) {
      console.error('Error loading sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      loadSessions();
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/sessions?search=${encodeURIComponent(searchQuery)}`);
      const data = await response.json();
      setSessions(data.sessions || []);
    } catch (error) {
      console.error('Error searching sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!confirm('Deseja excluir esta sessão?')) return;

    try {
      await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions(prev => prev.filter(s => s.id !== sessionId));
    } catch (error) {
      console.error('Error deleting session:', error);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (diff < 60000) return 'Agora';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}min`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d`;

    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed left-0 top-1/2 -translate-y-1/2 p-2 bg-zinc-800 border border-zinc-700 rounded-r-lg hover:bg-zinc-700 transition-colors z-20"
      >
        <ChevronRight size={20} className="text-zinc-400" />
      </button>
    );
  }

  return (
    <div className={`w-72 bg-zinc-900 border-r border-zinc-800 flex flex-col h-full ${className}`}>
      {/* Header */}
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-white">Conversas</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={onNewSession}
              className="p-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white transition-colors"
            >
              <Plus size={16} />
            </button>
            <button
              onClick={() => setIsOpen(false)}
              className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Buscar conversas..."
            className="w-full pl-9 pr-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
          />
        </div>
      </div>

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="animate-spin text-zinc-500" size={24} />
          </div>
        ) : sessions.length === 0 ? (
          <div className="text-center py-8 text-zinc-500 text-sm">
            Nenhuma conversa ainda
          </div>
        ) : (
          <div className="py-2">
            {sessions.map((session) => {
              const Icon = typeIcons[session.type];
              const isActive = session.id === currentSessionId;

              return (
                <button
                  key={session.id}
                  onClick={() => onSelectSession(session.id)}
                  className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-zinc-800 transition-colors text-left group ${
                    isActive ? 'bg-zinc-800' : ''
                  }`}
                >
                  <div className={`p-2 rounded-lg ${isActive ? 'bg-blue-600' : 'bg-zinc-700'}`}>
                    <Icon size={16} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-white truncate">
                        {session.title}
                      </span>
                      <span className="text-xs text-zinc-500 ml-2">
                        {formatDate(session.updatedAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-zinc-500">
                        {typeLabels[session.type]}
                      </span>
                      <span className="text-xs text-zinc-600">
                        {session.messageCount} msgs
                      </span>
                    </div>
                    {session.lastMessage && (
                      <p className="text-xs text-zinc-500 truncate mt-1">
                        {session.lastMessage}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={(e) => handleDelete(session.id, e)}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-600 rounded transition-all"
                  >
                    <X size={14} className="text-zinc-400 hover:text-white" />
                  </button>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
