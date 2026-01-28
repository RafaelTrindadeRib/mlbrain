'use client';

import { useState } from 'react';
import {
  Check,
  AlertCircle,
  HelpCircle,
  Image as ImageIcon,
  Plus,
  Trash2,
  DollarSign,
  Package,
  Truck,
  Tag,
} from 'lucide-react';
import { ListingDraft } from './index';
import { MediaUpload } from '../MediaUpload';

interface ListingFormProps {
  draft: ListingDraft;
  onChange: (updates: Partial<ListingDraft>) => void;
  errors: Array<{ field: string; message: string }>;
  warnings: Array<{ field: string; message: string }>;
  suggestions: string[];
}

type FieldStatus = 'empty' | 'suggested' | 'approved' | 'error';

function FieldWrapper({
  label,
  field,
  status,
  error,
  warning,
  hint,
  children,
}: {
  label: string;
  field: string;
  status: FieldStatus;
  error?: string;
  warning?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const statusColors = {
    empty: 'border-zinc-700',
    suggested: 'border-blue-500/50 bg-blue-500/5',
    approved: 'border-green-500/50 bg-green-500/5',
    error: 'border-red-500/50 bg-red-500/5',
  };

  const statusIcons = {
    empty: null,
    suggested: <HelpCircle size={16} className="text-blue-400" />,
    approved: <Check size={16} className="text-green-400" />,
    error: <AlertCircle size={16} className="text-red-400" />,
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-zinc-300 flex items-center gap-2">
          {label}
          {statusIcons[status]}
        </label>
        {hint && (
          <span className="text-xs text-zinc-500">{hint}</span>
        )}
      </div>
      <div className={`rounded-lg border ${statusColors[status]} transition-colors`}>
        {children}
      </div>
      {error && (
        <p className="text-sm text-red-400 flex items-center gap-1">
          <AlertCircle size={14} />
          {error}
        </p>
      )}
      {warning && !error && (
        <p className="text-sm text-yellow-400 flex items-center gap-1">
          <AlertCircle size={14} />
          {warning}
        </p>
      )}
    </div>
  );
}

export function ListingForm({
  draft,
  onChange,
  errors,
  warnings,
  suggestions,
}: ListingFormProps) {
  const [showImageUpload, setShowImageUpload] = useState(false);

  const getFieldError = (field: string) => errors.find(e => e.field === field)?.message;
  const getFieldWarning = (field: string) => warnings.find(w => w.field === field)?.message;

  const getFieldStatus = (field: string, value: any): FieldStatus => {
    if (getFieldError(field)) return 'error';
    if (!value || (Array.isArray(value) && value.length === 0)) return 'empty';
    return 'approved';
  };

  const handleImageUpload = (file: File, url: string) => {
    onChange({ pictures: [...draft.pictures, url] });
    setShowImageUpload(false);
  };

  const handleRemoveImage = (index: number) => {
    onChange({ pictures: draft.pictures.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-6">
      {/* Images */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-white flex items-center gap-2">
            <ImageIcon size={18} className="text-blue-400" />
            Imagens
          </h3>
          <span className="text-sm text-zinc-500">
            {draft.pictures.length}/12 imagens
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {draft.pictures.map((url, index) => (
            <div
              key={index}
              className="aspect-square relative bg-white rounded-lg overflow-hidden group"
            >
              <img src={url} alt={`Imagem ${index + 1}`} className="w-full h-full object-contain" />
              <button
                onClick={() => handleRemoveImage(index)}
                className="absolute top-2 right-2 p-1 bg-red-600 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 size={14} />
              </button>
              {index === 0 && (
                <span className="absolute bottom-2 left-2 px-2 py-1 bg-blue-600 text-white text-xs rounded">
                  Principal
                </span>
              )}
            </div>
          ))}

          {draft.pictures.length < 12 && (
            <button
              onClick={() => setShowImageUpload(true)}
              className="aspect-square border-2 border-dashed border-zinc-700 rounded-lg flex flex-col items-center justify-center gap-2 hover:border-zinc-600 transition-colors"
            >
              <Plus size={24} className="text-zinc-500" />
              <span className="text-xs text-zinc-500">Adicionar</span>
            </button>
          )}
        </div>

        {showImageUpload && (
          <div className="mt-3">
            <MediaUpload
              onUpload={handleImageUpload}
              accept="image/*"
            />
          </div>
        )}
      </div>

      {/* Title */}
      <FieldWrapper
        label="Título"
        field="title"
        status={getFieldStatus('title', draft.title)}
        error={getFieldError('title')}
        warning={getFieldWarning('title')}
        hint={`${draft.title.length}/60`}
      >
        <input
          type="text"
          value={draft.title}
          onChange={(e) => onChange({ title: e.target.value.slice(0, 60) })}
          placeholder="Ex: Kit 10 Capinhas iPhone 15 Pro Max Silicone"
          className="w-full px-4 py-3 bg-transparent text-white placeholder-zinc-500 focus:outline-none"
          maxLength={60}
        />
      </FieldWrapper>

      {/* Category */}
      <FieldWrapper
        label="Categoria"
        field="categoryId"
        status={getFieldStatus('categoryId', draft.categoryId)}
        error={getFieldError('categoryId')}
      >
        <div className="px-4 py-3 text-white">
          {draft.categoryName || 'Categoria será detectada automaticamente'}
          {draft.categoryId && (
            <span className="text-xs text-zinc-500 ml-2">
              ({draft.categoryId})
            </span>
          )}
        </div>
      </FieldWrapper>

      {/* Price */}
      <FieldWrapper
        label="Preço"
        field="price"
        status={getFieldStatus('price', draft.price)}
        error={getFieldError('price')}
        warning={getFieldWarning('price')}
      >
        <div className="flex items-center">
          <span className="px-4 py-3 text-zinc-400 border-r border-zinc-700">R$</span>
          <input
            type="number"
            value={draft.price || ''}
            onChange={(e) => onChange({ price: parseFloat(e.target.value) || 0 })}
            placeholder="0,00"
            className="flex-1 px-4 py-3 bg-transparent text-white placeholder-zinc-500 focus:outline-none"
            step="0.01"
            min="0"
          />
        </div>
        {draft.priceReasoning && (
          <div className="px-4 py-2 border-t border-zinc-700 text-xs text-zinc-400">
            {draft.priceReasoning}
          </div>
        )}
      </FieldWrapper>

      {/* Quantity */}
      <FieldWrapper
        label="Quantidade disponível"
        field="availableQuantity"
        status={getFieldStatus('availableQuantity', draft.availableQuantity)}
        error={getFieldError('availableQuantity')}
      >
        <input
          type="number"
          value={draft.availableQuantity}
          onChange={(e) => onChange({ availableQuantity: parseInt(e.target.value) || 1 })}
          className="w-full px-4 py-3 bg-transparent text-white focus:outline-none"
          min="1"
        />
      </FieldWrapper>

      {/* Condition */}
      <div>
        <label className="text-sm font-medium text-zinc-300 mb-2 block">Condição</label>
        <div className="flex gap-3">
          {(['new', 'used', 'refurbished'] as const).map((condition) => (
            <button
              key={condition}
              onClick={() => onChange({ condition })}
              className={`flex-1 px-4 py-3 rounded-lg border transition-colors ${
                draft.condition === condition
                  ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                  : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
              }`}
            >
              {condition === 'new' ? 'Novo' : condition === 'used' ? 'Usado' : 'Recondicionado'}
            </button>
          ))}
        </div>
      </div>

      {/* Description */}
      <FieldWrapper
        label="Descrição"
        field="description"
        status={getFieldStatus('description', draft.description)}
        error={getFieldError('description')}
        warning={getFieldWarning('description')}
        hint={`${draft.description.length} caracteres`}
      >
        <textarea
          value={draft.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="Descreva o produto em detalhes..."
          rows={6}
          className="w-full px-4 py-3 bg-transparent text-white placeholder-zinc-500 focus:outline-none resize-none"
        />
      </FieldWrapper>

      {/* Shipping */}
      <div>
        <h3 className="font-medium text-white flex items-center gap-2 mb-3">
          <Truck size={18} className="text-blue-400" />
          Envio
        </h3>

        <div className="space-y-3">
          <label className="flex items-center gap-3 p-4 bg-zinc-800 rounded-lg cursor-pointer hover:bg-zinc-700/70 transition-colors">
            <input
              type="checkbox"
              checked={draft.shipping.freeShipping}
              onChange={(e) => onChange({
                shipping: { ...draft.shipping, freeShipping: e.target.checked }
              })}
              className="w-5 h-5 rounded border-zinc-600 text-blue-600 focus:ring-blue-500 bg-zinc-700"
            />
            <div>
              <span className="text-white">Frete grátis</span>
              <p className="text-xs text-zinc-400">Aumenta suas chances de venda</p>
            </div>
          </label>

          <div className="flex gap-3">
            {(['me2', 'custom'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => onChange({
                  shipping: { ...draft.shipping, mode }
                })}
                className={`flex-1 px-4 py-3 rounded-lg border transition-colors ${
                  draft.shipping.mode === mode
                    ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
                }`}
              >
                {mode === 'me2' ? 'Mercado Envios' : 'Envio próprio'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Suggestions */}
      {suggestions.length > 0 && (
        <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
          <h4 className="font-medium text-blue-400 mb-2">Dicas</h4>
          <ul className="space-y-1 text-sm text-zinc-300">
            {suggestions.map((suggestion, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="text-blue-400">•</span>
                {suggestion}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
