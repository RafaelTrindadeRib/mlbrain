'use client';

import { useState, useRef, useCallback } from 'react';
import { Upload, X, Image as ImageIcon, Mic, Loader2, Check } from 'lucide-react';

interface MediaUploadProps {
  onUpload: (file: File, url: string) => void;
  onAnalyze?: (url: string) => void;
  accept?: string;
  maxSize?: number;
  className?: string;
}

export function MediaUpload({
  onUpload,
  onAnalyze,
  accept = 'image/*,audio/*',
  maxSize = 10 * 1024 * 1024,
  className = '',
}: MediaUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ url: string; type: 'image' | 'audio' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setError(null);

    // Validate size
    if (file.size > maxSize) {
      setError(`Arquivo muito grande. Máximo: ${maxSize / (1024 * 1024)}MB`);
      return;
    }

    // Validate type
    const isImage = file.type.startsWith('image/');
    const isAudio = file.type.startsWith('audio/');

    if (!isImage && !isAudio) {
      setError('Tipo de arquivo não suportado');
      return;
    }

    // Create preview
    if (isImage) {
      const url = URL.createObjectURL(file);
      setPreview({ url, type: 'image' });
    } else {
      setPreview({ url: URL.createObjectURL(file), type: 'audio' });
    }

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
        const data = await response.json();
        throw new Error(data.error || 'Erro no upload');
      }

      const data = await response.json();
      onUpload(file, data.url);

      if (onAnalyze && isImage) {
        onAnalyze(data.url);
      }
    } catch (err: any) {
      setError(err.message || 'Erro no upload');
      setPreview(null);
    } finally {
      setUploading(false);
    }
  }, [maxSize, onUpload, onAnalyze]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  }, [handleFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleClick = () => {
    inputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const clearPreview = () => {
    if (preview) {
      URL.revokeObjectURL(preview.url);
    }
    setPreview(null);
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleInputChange}
        className="hidden"
      />

      {preview ? (
        <div className="relative">
          {preview.type === 'image' ? (
            <div className="relative rounded-lg overflow-hidden border border-zinc-700">
              <img
                src={preview.url}
                alt="Preview"
                className="max-w-full max-h-48 object-contain bg-zinc-800"
              />
              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                  <Loader2 className="animate-spin text-white" size={24} />
                </div>
              )}
              {!uploading && (
                <div className="absolute top-2 right-2 flex gap-2">
                  <button
                    onClick={clearPreview}
                    className="p-1 bg-red-600 hover:bg-red-700 rounded-full text-white"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 bg-zinc-800 rounded-lg border border-zinc-700">
              <Mic className="text-blue-400" size={24} />
              <audio src={preview.url} controls className="flex-1" />
              {!uploading && (
                <button
                  onClick={clearPreview}
                  className="p-1 bg-red-600 hover:bg-red-700 rounded-full text-white"
                >
                  <X size={16} />
                </button>
              )}
              {uploading && <Loader2 className="animate-spin text-zinc-400" size={20} />}
            </div>
          )}
        </div>
      ) : (
        <div
          onClick={handleClick}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`
            flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors
            ${isDragging
              ? 'border-blue-500 bg-blue-500/10'
              : 'border-zinc-700 hover:border-zinc-600 bg-zinc-800/50'
            }
          `}
        >
          <Upload size={32} className={isDragging ? 'text-blue-400' : 'text-zinc-500'} />
          <p className="mt-2 text-sm text-zinc-400">
            Arraste ou clique para enviar
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Imagens (até 10MB) ou áudio (até 25MB)
          </p>
        </div>
      )}

      {error && (
        <p className="mt-2 text-sm text-red-400">{error}</p>
      )}
    </div>
  );
}

export function MediaUploadButton({
  onUpload,
  accept = 'image/*,audio/*',
  className = '',
}: Omit<MediaUploadProps, 'onAnalyze'>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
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
      onUpload(file, data.url);
    } catch (err) {
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={`p-2 text-zinc-400 hover:text-zinc-200 transition-colors ${className}`}
      >
        {uploading ? (
          <Loader2 size={20} className="animate-spin" />
        ) : (
          <ImageIcon size={20} />
        )}
      </button>
    </>
  );
}
