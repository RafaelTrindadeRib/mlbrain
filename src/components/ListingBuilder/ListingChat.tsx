'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Bot, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { ListingDraft } from './index';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ListingChatProps {
  sessionId: string | null;
  draft: ListingDraft;
  onSuggestion: (field: string, value: string | number) => void;
}

export function ListingChat({ sessionId, draft, onSuggestion }: ListingChatProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Estou analisando as informações do seu produto. Me pergunte qualquer coisa ou peça para melhorar algum campo!',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messages.map(m => ({ role: m.role, content: m.content })),
          query: userMessage,
          context: {
            type: 'listing-builder',
            draft: {
              title: draft.title,
              category: draft.categoryName,
              price: draft.price,
              description: draft.description?.slice(0, 200),
            },
          },
        }),
      });

      const data = await response.json();

      if (data.response) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);

        // Check if response contains field suggestions
        extractAndApplySuggestions(data.response);
      }
    } catch (error) {
      console.error('Chat error:', error);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Desculpe, ocorreu um erro. Tente novamente.',
      }]);
    } finally {
      setLoading(false);
    }
  };

  const extractAndApplySuggestions = (response: string) => {
    // Simple pattern matching for common suggestions
    // This could be enhanced with structured responses from the API

    // Title suggestion
    const titleMatch = response.match(/título sugerido[:\s]+"([^"]+)"/i);
    if (titleMatch) {
      // Don't auto-apply, just make it available
      console.log('Title suggestion:', titleMatch[1]);
    }

    // Price suggestion
    const priceMatch = response.match(/preço sugerido[:\s]+R?\$?\s*([\d.,]+)/i);
    if (priceMatch) {
      console.log('Price suggestion:', priceMatch[1]);
    }
  };

  const quickActions = [
    { label: 'Melhorar título', action: 'Sugira um título melhor para este produto' },
    { label: 'Sugerir preço', action: 'Qual preço você sugere baseado nos concorrentes?' },
    { label: 'Melhorar descrição', action: 'Melhore a descrição do produto' },
  ];

  const handleQuickAction = (action: string) => {
    setInput(action);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <Bot size={18} className="text-blue-400" />
          <span className="font-medium text-white">Assistente</span>
          <Sparkles size={14} className="text-yellow-400" />
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[90%] px-3 py-2 rounded-lg text-sm ${
                message.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : 'bg-zinc-800 text-zinc-100'
              }`}
            >
              {message.role === 'assistant' ? (
                <ReactMarkdown
                  components={{
                    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                    ul: ({ children }) => <ul className="list-disc list-inside mb-2">{children}</ul>,
                    li: ({ children }) => <li>{children}</li>,
                    strong: ({ children }) => <strong className="font-bold">{children}</strong>,
                  }}
                >
                  {message.content}
                </ReactMarkdown>
              ) : (
                <p>{message.content}</p>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-zinc-800 px-3 py-2 rounded-lg">
              <Loader2 size={16} className="animate-spin text-zinc-400" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      {messages.length <= 2 && (
        <div className="px-4 py-2 border-t border-zinc-800">
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => handleQuickAction(action.action)}
                className="px-3 py-1.5 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition-colors"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-zinc-800">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Peça ajuda com o anúncio..."
            className="flex-1 px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-2 bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
          >
            <Send size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
