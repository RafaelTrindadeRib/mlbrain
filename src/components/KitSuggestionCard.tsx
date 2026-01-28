'use client';

import { useState } from 'react';
import { Package, Plus, TrendingUp, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

interface KitItem {
  mlId: string;
  title: string;
  price: number;
  thumbnail: string;
}

interface KitSuggestion {
  items: KitItem[];
  suggestedName: string;
  suggestedPrice: number;
  originalTotalPrice: number;
  discountPercent: number;
  reasoning: string;
  estimatedIncrease: string;
  confidence: 'high' | 'medium' | 'low';
}

interface KitSuggestionCardProps {
  suggestion: KitSuggestion;
  onCreateKit?: (suggestion: KitSuggestion) => void;
}

const confidenceColors = {
  high: 'bg-green-500/20 text-green-400',
  medium: 'bg-yellow-500/20 text-yellow-400',
  low: 'bg-zinc-500/20 text-zinc-400',
};

const confidenceLabels = {
  high: 'Alta confiança',
  medium: 'Média confiança',
  low: 'Baixa confiança',
};

export function KitSuggestionCard({ suggestion, onCreateKit }: KitSuggestionCardProps) {
  const [expanded, setExpanded] = useState(false);

  const savings = suggestion.originalTotalPrice - suggestion.suggestedPrice;

  return (
    <div className="bg-zinc-800 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-purple-500/20 rounded-lg">
            <Package className="text-purple-400" size={24} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h4 className="font-medium text-white">{suggestion.suggestedName}</h4>
              <span className={`px-2 py-0.5 text-xs rounded-full ${confidenceColors[suggestion.confidence]}`}>
                {confidenceLabels[suggestion.confidence]}
              </span>
            </div>
            <p className="text-sm text-zinc-400">{suggestion.reasoning}</p>
          </div>
        </div>

        {/* Price Info */}
        <div className="mt-4 p-3 bg-zinc-900 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-zinc-400">Preço individual total:</span>
            <span className="text-sm text-zinc-400 line-through">
              R$ {suggestion.originalTotalPrice.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-zinc-400">Preço sugerido do kit:</span>
            <span className="text-lg font-bold text-white">
              R$ {suggestion.suggestedPrice.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-green-400">
              Economia pro cliente: R$ {savings.toFixed(2)} ({suggestion.discountPercent}% off)
            </span>
          </div>
        </div>

        {/* Impact */}
        <div className="mt-3 flex items-center gap-2 text-sm">
          <TrendingUp size={16} className="text-emerald-400" />
          <span className="text-emerald-400">{suggestion.estimatedIncrease}</span>
        </div>
      </div>

      {/* Products Toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-2 flex items-center justify-between bg-zinc-700/50 hover:bg-zinc-700 transition-colors"
      >
        <span className="text-sm text-zinc-400">
          {suggestion.items.length} produtos no kit
        </span>
        {expanded ? (
          <ChevronUp size={16} className="text-zinc-400" />
        ) : (
          <ChevronDown size={16} className="text-zinc-400" />
        )}
      </button>

      {/* Products List */}
      {expanded && (
        <div className="p-4 border-t border-zinc-700 space-y-3">
          {suggestion.items.map((item, index) => (
            <div key={item.mlId} className="flex items-center gap-3">
              <img
                src={item.thumbnail}
                alt={item.title}
                className="w-12 h-12 object-contain bg-white rounded-lg"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white truncate">{item.title}</p>
                <p className="text-sm text-zinc-400">R$ {item.price.toFixed(2)}</p>
              </div>
              {index < suggestion.items.length - 1 && (
                <Plus size={16} className="text-zinc-500" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Action */}
      <div className="p-4 border-t border-zinc-700">
        <button
          onClick={() => onCreateKit?.(suggestion)}
          className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
        >
          <Sparkles size={18} />
          Criar este kit
        </button>
      </div>
    </div>
  );
}

interface KitSuggestionsListProps {
  suggestions: KitSuggestion[];
  onCreateKit?: (suggestion: KitSuggestion) => void;
}

export function KitSuggestionsList({ suggestions, onCreateKit }: KitSuggestionsListProps) {
  if (suggestions.length === 0) {
    return (
      <div className="text-center py-8">
        <Package size={48} className="mx-auto text-zinc-600 mb-4" />
        <h3 className="text-lg font-medium text-zinc-300 mb-2">
          Nenhuma sugestão de kit
        </h3>
        <p className="text-sm text-zinc-500">
          Adicione mais produtos para receber sugestões de kits
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Sparkles className="text-purple-400" size={20} />
        <h3 className="font-medium text-white">Sugestões de Kits</h3>
        <span className="px-2 py-0.5 bg-purple-500/20 text-purple-400 text-xs rounded-full">
          {suggestions.length} oportunidades
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {suggestions.map((suggestion, index) => (
          <KitSuggestionCard
            key={index}
            suggestion={suggestion}
            onCreateKit={onCreateKit}
          />
        ))}
      </div>
    </div>
  );
}
