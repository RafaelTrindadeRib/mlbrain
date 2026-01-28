'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Loader2, Bot, User, Sparkles, DollarSign, Zap, Play, Image as ImageIcon, Mic, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

// Extrai o ID do vídeo do YouTube de uma URL
function extractYoutubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  return null;
}

// Componente de vídeo embedado
function YouTubeEmbed({ videoId }: { videoId: string }) {
  const [showVideo, setShowVideo] = useState(false);

  if (!showVideo) {
    return (
      <div
        onClick={() => setShowVideo(true)}
        className="relative cursor-pointer group my-3 rounded-lg overflow-hidden inline-block"
      >
        <img
          src={`https://img.youtube.com/vi/${videoId}/mqdefault.jpg`}
          alt="Thumbnail do vídeo"
          className="w-full max-w-[320px] rounded-lg"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/50 transition-colors">
          <div className="w-14 h-14 bg-red-600 rounded-full flex items-center justify-center shadow-lg">
            <Play size={28} className="text-white ml-1" fill="white" />
          </div>
        </div>
        <span className="absolute bottom-2 left-2 text-xs text-white bg-black/70 px-2 py-1 rounded">
          Clique para assistir
        </span>
      </div>
    );
  }

  return (
    <div className="my-3 rounded-lg overflow-hidden">
      <iframe
        width="320"
        height="180"
        src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
        title="YouTube video"
        frameBorder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="rounded-lg"
      />
    </div>
  );
}

// Renderiza o conteúdo da mensagem com Markdown e vídeos embedados
function MessageContent({ content }: { content: string }) {
  // Primeiro, extrai URLs do YouTube e substitui por placeholders
  const youtubeRegex = /(https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)[a-zA-Z0-9_-]+(?:[^\s)]*)?)/g;

  const videos: string[] = [];
  const processedContent = content.replace(youtubeRegex, (match) => {
    const videoId = extractYoutubeId(match);
    if (videoId) {
      videos.push(videoId);
      return `%%YOUTUBE_${videos.length - 1}%%`;
    }
    return match;
  });

  // Divide o conteúdo em partes (texto markdown e placeholders de vídeo)
  const parts = processedContent.split(/(%%YOUTUBE_\d+%%)/);

  return (
    <div className="text-sm leading-relaxed prose prose-invert prose-sm max-w-none">
      {parts.map((part, i) => {
        const videoMatch = part.match(/%%YOUTUBE_(\d+)%%/);
        if (videoMatch) {
          const videoIndex = parseInt(videoMatch[1]);
          return <YouTubeEmbed key={i} videoId={videos[videoIndex]} />;
        }

        if (!part.trim()) return null;

        return (
          <ReactMarkdown
            key={i}
            components={{
              // Customiza a renderização de elementos
              h1: ({ children }) => <h1 className="text-lg font-bold text-white mt-3 mb-2">{children}</h1>,
              h2: ({ children }) => <h2 className="text-base font-bold text-white mt-3 mb-2">{children}</h2>,
              h3: ({ children }) => <h3 className="text-sm font-bold text-white mt-2 mb-1">{children}</h3>,
              p: ({ children }) => <p className="mb-2 text-zinc-100">{children}</p>,
              ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>,
              ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>,
              li: ({ children }) => <li className="text-zinc-200">{children}</li>,
              strong: ({ children }) => <strong className="font-bold text-white">{children}</strong>,
              em: ({ children }) => <em className="italic text-zinc-300">{children}</em>,
              code: ({ children }) => <code className="bg-zinc-700 px-1 py-0.5 rounded text-xs">{children}</code>,
              a: ({ href, children }) => (
                <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                  {children}
                </a>
              ),
            }}
          >
            {part}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  cached?: boolean;
  imageUrl?: string;
}

interface UsageInfo {
  budgetRemaining: string;
  cached: boolean;
}

interface ChatProps {
  onImageAnalyzed?: (imageUrl: string) => void;
}

export function Chat({ onImageAnalyzed }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [pendingImage, setPendingImage] = useState<{ file: File; url: string; previewUrl: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate
    if (!file.type.startsWith('image/')) {
      alert('Apenas imagens são suportadas no chat');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert('Imagem muito grande. Máximo: 10MB');
      return;
    }

    // Create preview
    const previewUrl = URL.createObjectURL(file);

    // Upload
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Erro no upload');
      }

      const data = await response.json();
      setPendingImage({ file, url: data.url, previewUrl });
    } catch (error) {
      console.error('Upload error:', error);
      alert('Erro ao fazer upload da imagem');
      URL.revokeObjectURL(previewUrl);
    } finally {
      setUploading(false);
    }

    // Clear input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const clearPendingImage = () => {
    if (pendingImage) {
      URL.revokeObjectURL(pendingImage.previewUrl);
      setPendingImage(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && !pendingImage) || loading) return;

    const userMessage = input.trim();
    const imageUrl = pendingImage?.url;
    setInput('');
    clearPendingImage();

    // Guarda o histórico ATUAL antes de adicionar a nova mensagem
    const currentHistory = [...messages];

    setMessages((prev) => [...prev, {
      role: 'user',
      content: userMessage || (imageUrl ? 'Analisar imagem' : ''),
      imageUrl,
    }]);
    setLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: currentHistory, // Envia o histórico completo
          query: userMessage || 'Analise esta imagem de produto',
          imageUrl,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao processar');
      }

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.response, cached: data.cached },
      ]);

      // Check if IA is asking about creating a listing
      if (imageUrl && data.response.toLowerCase().includes('criar') && data.response.toLowerCase().includes('anúncio')) {
        // Could trigger the listing builder here
      }

      // Atualiza info de custo
      if (data.usage) {
        setUsage({
          budgetRemaining: data.usage.budgetRemaining,
          cached: data.cached,
        });
      }
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Desculpe, ocorreu um erro ao processar sua mensagem.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions = [
    'Qual margem ideal pra vender no ML?',
    'Como escolher produtos?',
    'Categorias que mais vendem?',
    'Como calcular preço?',
  ];

  return (
    <div className="flex flex-col h-[600px] bg-zinc-900 border border-zinc-700 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 bg-zinc-800/50">
        <div className="flex items-center gap-2">
          <Bot size={20} className="text-blue-400" />
          <span className="font-medium text-white">MLBrain</span>
          <Sparkles size={14} className="text-yellow-400" />
        </div>
        {usage && (
          <div className="flex items-center gap-2 text-xs">
            {usage.cached && (
              <span className="flex items-center gap-1 px-2 py-1 bg-green-500/20 text-green-400 rounded-full">
                <Zap size={12} />
                Cache
              </span>
            )}
            <span className="flex items-center gap-1 px-2 py-1 bg-zinc-700 text-zinc-300 rounded-full">
              <DollarSign size={12} />
              {usage.budgetRemaining} restante
            </span>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <Bot size={48} className="text-zinc-600 mb-4" />
            <h3 className="text-lg font-medium text-zinc-300 mb-2">
              Pergunte sobre vendas no ML
            </h3>
            <p className="text-sm text-zinc-500 mb-6 max-w-md">
              Uso a base de conhecimento que você alimentou pra responder.
              {onImageAnalyzed && ' Envie uma imagem para criar um anúncio.'}
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="px-3 py-2 text-sm bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg border border-zinc-700 hover:border-zinc-600 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {message.role === 'assistant' && (
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
                  <Bot size={16} className="text-white" />
                </div>
              )}
              <div className="flex flex-col">
                {/* Image preview in message */}
                {message.imageUrl && (
                  <div className="mb-2 max-w-[200px]">
                    <img
                      src={message.imageUrl}
                      alt="Uploaded"
                      className="rounded-lg border border-zinc-700"
                    />
                  </div>
                )}
                <div
                  className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                    message.role === 'user'
                      ? 'bg-blue-600 text-white rounded-br-md'
                      : 'bg-zinc-800 text-zinc-100 rounded-bl-md'
                  }`}
                >
                  {message.role === 'assistant' ? (
                    <MessageContent content={message.content} />
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
                  )}
                </div>
                {message.role === 'assistant' && message.cached && (
                  <span className="text-[10px] text-green-500 mt-1 flex items-center gap-1">
                    <Zap size={10} /> Resposta do cache (sem custo)
                  </span>
                )}

                {/* Create listing button for images */}
                {message.imageUrl && message.role === 'user' && onImageAnalyzed && (
                  <button
                    onClick={() => onImageAnalyzed(message.imageUrl!)}
                    className="mt-2 px-3 py-1.5 text-xs bg-green-600 hover:bg-green-700 text-white rounded-lg self-end transition-colors"
                  >
                    Criar anúncio com esta imagem
                  </button>
                )}
              </div>
              {message.role === 'user' && (
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-zinc-600 flex items-center justify-center">
                  <User size={16} className="text-white" />
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex gap-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
              <Bot size={16} className="text-white" />
            </div>
            <div className="bg-zinc-800 px-4 py-3 rounded-2xl rounded-bl-md">
              <Loader2 size={18} className="animate-spin text-zinc-400" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Pending Image Preview */}
      {pendingImage && (
        <div className="px-4 py-2 border-t border-zinc-700 bg-zinc-800/50">
          <div className="flex items-center gap-3">
            <div className="relative">
              <img
                src={pendingImage.previewUrl}
                alt="Preview"
                className="w-16 h-16 object-cover rounded-lg border border-zinc-600"
              />
              <button
                onClick={clearPendingImage}
                className="absolute -top-2 -right-2 p-1 bg-red-600 rounded-full text-white"
              >
                <X size={12} />
              </button>
            </div>
            <span className="text-sm text-zinc-400">Imagem anexada</span>
          </div>
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-zinc-700 bg-zinc-800/30">
        <div className="flex gap-2">
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Image upload button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || loading}
            className="px-3 py-3 bg-zinc-800 hover:bg-zinc-700 disabled:bg-zinc-800 disabled:cursor-not-allowed text-zinc-400 hover:text-white rounded-xl transition-colors"
          >
            {uploading ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <ImageIcon size={20} />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={pendingImage ? "Adicione um comentário..." : "Pergunte sobre vendas no ML..."}
            className="flex-1 px-4 py-3 bg-zinc-800 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || (!input.trim() && !pendingImage)}
            className="px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white rounded-xl transition-colors"
          >
            <Send size={20} />
          </button>
        </div>
      </form>
    </div>
  );
}
