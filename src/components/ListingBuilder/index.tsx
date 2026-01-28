'use client';

import { useState, useEffect } from 'react';
import { X, Loader2, Check, AlertCircle, Rocket } from 'lucide-react';
import { ListingForm } from './ListingForm';
import { ListingChat } from './ListingChat';

export interface ListingDraft {
  title: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  priceReasoning?: string;
  description: string;
  condition: 'new' | 'used' | 'refurbished';
  availableQuantity: number;
  pictures: string[];
  attributes: Array<{
    id: string;
    name?: string;
    valueName: string;
    valueId?: string;
  }>;
  variations?: Array<{
    attributeCombinations: Array<{ id: string; valueName: string; valueId?: string }>;
    price: number;
    availableQuantity: number;
    pictureIds: string[];
  }>;
  shipping: {
    freeShipping: boolean;
    mode: 'me2' | 'custom';
    dimensions?: {
      height: number;
      width: number;
      length: number;
      weight: number;
    };
  };
}

interface ListingBuilderProps {
  imageUrl?: string;
  onClose: () => void;
  onPublished?: (listing: any) => void;
}

export function ListingBuilder({ imageUrl, onClose, onPublished }: ListingBuilderProps) {
  const [loading, setLoading] = useState(!!imageUrl);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ListingDraft>({
    title: '',
    categoryId: '',
    price: 0,
    description: '',
    condition: 'new',
    availableQuantity: 1,
    pictures: imageUrl ? [imageUrl] : [],
    attributes: [],
    shipping: {
      freeShipping: false,
      mode: 'me2',
    },
  });
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [validationErrors, setValidationErrors] = useState<Array<{ field: string; message: string }>>([]);
  const [validationWarnings, setValidationWarnings] = useState<Array<{ field: string; message: string }>>([]);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  useEffect(() => {
    if (imageUrl) {
      analyzeImage(imageUrl);
    }
  }, [imageUrl]);

  const analyzeImage = async (url: string) => {
    setLoading(true);
    try {
      const response = await fetch('/api/listing-builder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: url }),
      });

      const data = await response.json();

      if (data.sessionId) {
        setSessionId(data.sessionId);
      }

      if (data.draft) {
        setDraft(prev => ({
          ...prev,
          ...data.draft,
          pictures: [url],
        }));
      }

      if (data.suggestions) {
        setSuggestions(data.suggestions);
      }
    } catch (error) {
      console.error('Error analyzing image:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDraftChange = (updates: Partial<ListingDraft>) => {
    setDraft(prev => ({ ...prev, ...updates }));
    // Clear validation errors for changed fields
    setValidationErrors(prev =>
      prev.filter(e => !Object.keys(updates).includes(e.field))
    );
  };

  const handleValidate = async () => {
    try {
      const response = await fetch('/api/listing-builder/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft }),
      });

      const data = await response.json();
      setValidationErrors(data.errors || []);
      setValidationWarnings(data.warnings || []);

      return data.valid;
    } catch (error) {
      console.error('Validation error:', error);
      return false;
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    setPublishError(null);

    try {
      // Validate first
      const isValid = await handleValidate();
      if (!isValid) {
        setPublishing(false);
        return;
      }

      // Publish
      const response = await fetch('/api/listing-builder/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft, sessionId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao publicar');
      }

      onPublished?.(data.listing);
      onClose();
    } catch (error: any) {
      setPublishError(error.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleChatSuggestion = (field: string, value: string | number) => {
    handleDraftChange({ [field]: value });
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
        <div className="bg-zinc-900 rounded-xl p-8 text-center">
          <Loader2 className="animate-spin text-blue-400 mx-auto mb-4" size={48} />
          <h3 className="text-lg font-medium text-white mb-2">Analisando produto...</h3>
          <p className="text-sm text-zinc-400">Identificando categoria, sugerindo preço e mais</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 rounded-xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-lg">
              <Rocket size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Criar Anúncio</h2>
              <p className="text-sm text-zinc-400">
                {draft.title ? draft.title.slice(0, 40) + '...' : 'Novo anúncio'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {/* Form */}
          <div className="flex-1 overflow-y-auto p-6">
            <ListingForm
              draft={draft}
              onChange={handleDraftChange}
              errors={validationErrors}
              warnings={validationWarnings}
              suggestions={suggestions}
            />
          </div>

          {/* Chat Sidebar */}
          <div className="w-96 border-l border-zinc-800 flex flex-col">
            <ListingChat
              sessionId={sessionId}
              draft={draft}
              onSuggestion={handleChatSuggestion}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-4 text-sm">
            {validationErrors.length > 0 && (
              <span className="flex items-center gap-1 text-red-400">
                <AlertCircle size={16} />
                {validationErrors.length} erro(s)
              </span>
            )}
            {validationWarnings.length > 0 && (
              <span className="flex items-center gap-1 text-yellow-400">
                <AlertCircle size={16} />
                {validationWarnings.length} alerta(s)
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {publishError && (
              <span className="text-sm text-red-400">{publishError}</span>
            )}
            <button
              onClick={handleValidate}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors"
            >
              Validar
            </button>
            <button
              onClick={handlePublish}
              disabled={publishing || validationErrors.length > 0}
              className="px-6 py-2 bg-green-600 hover:bg-green-700 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              {publishing ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Publicando...
                </>
              ) : (
                <>
                  <Rocket size={18} />
                  Publicar no ML
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
