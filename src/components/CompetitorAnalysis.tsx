'use client';

import { useState } from 'react';
import {
  Search,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  Package,
  Truck,
  BarChart3,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface CompetitorData {
  query: string;
  totalResults: number;
  priceStats: {
    min: number;
    max: number;
    avg: number;
    median: number;
    percentiles: {
      p25: number;
      p50: number;
      p75: number;
    };
  };
  topSellers: Array<{
    id: string;
    nickname: string;
    listingCount: number;
    avgPrice: number;
  }>;
  titlePatterns: Array<{
    pattern: string;
    count: number;
    avgPrice: number;
  }>;
  shippingStats: {
    freeShippingPercent: number;
    avgPriceWithFreeShipping: number;
    avgPriceWithoutFreeShipping: number;
  };
  recommendations: string[];
}

interface CompetitorAnalysisProps {
  onPriceSelect?: (price: number) => void;
}

export function CompetitorAnalysis({ onPriceSelect }: CompetitorAnalysisProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CompetitorData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/ml/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), analyze: true }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Erro na busca');
      }

      setData(result.analysis);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  return (
    <div className="space-y-6">
      {/* Search Form */}
      <form onSubmit={handleSearch} className="flex gap-3">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar concorrentes (ex: capinha iphone 15)"
            className="w-full pl-12 pr-4 py-3 bg-zinc-800 border border-zinc-700 rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center gap-2"
        >
          {loading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <BarChart3 size={18} />
          )}
          Analisar
        </button>
      </form>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2 text-red-400">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Overview */}
          <div className="p-4 bg-zinc-800 rounded-lg">
            <h3 className="font-medium text-white mb-3">
              Resultados para "{data.query}"
            </h3>
            <p className="text-sm text-zinc-400">
              {data.totalResults.toLocaleString()} anúncios encontrados
            </p>
          </div>

          {/* Price Stats */}
          <div>
            <h3 className="font-medium text-white flex items-center gap-2 mb-4">
              <DollarSign size={18} className="text-green-400" />
              Análise de Preços
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">Mínimo</span>
                <span className="text-xl font-bold text-white">
                  {formatCurrency(data.priceStats.min)}
                </span>
              </div>
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">Máximo</span>
                <span className="text-xl font-bold text-white">
                  {formatCurrency(data.priceStats.max)}
                </span>
              </div>
              <div className="p-4 bg-zinc-800 rounded-lg border border-blue-500/30">
                <span className="text-sm text-zinc-400 block mb-1">Média</span>
                <span className="text-xl font-bold text-blue-400">
                  {formatCurrency(data.priceStats.avg)}
                </span>
              </div>
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">Mediana</span>
                <span className="text-xl font-bold text-white">
                  {formatCurrency(data.priceStats.median)}
                </span>
              </div>
            </div>

            {/* Price Distribution */}
            <div className="p-4 bg-zinc-800 rounded-lg">
              <h4 className="text-sm font-medium text-zinc-300 mb-3">Distribuição de Preços</h4>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="h-2 bg-zinc-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-green-500 via-blue-500 to-red-500"
                      style={{ width: '100%' }}
                    />
                  </div>
                  <div className="flex justify-between mt-2 text-xs text-zinc-500">
                    <span>25%: {formatCurrency(data.priceStats.percentiles.p25)}</span>
                    <span>50%: {formatCurrency(data.priceStats.percentiles.p50)}</span>
                    <span>75%: {formatCurrency(data.priceStats.percentiles.p75)}</span>
                  </div>
                </div>
              </div>

              {onPriceSelect && (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => onPriceSelect(data.priceStats.percentiles.p25)}
                    className="flex-1 px-3 py-2 bg-green-500/20 hover:bg-green-500/30 text-green-400 text-sm rounded-lg transition-colors"
                  >
                    Usar P25 (competitivo)
                  </button>
                  <button
                    onClick={() => onPriceSelect(data.priceStats.avg)}
                    className="flex-1 px-3 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-sm rounded-lg transition-colors"
                  >
                    Usar média
                  </button>
                  <button
                    onClick={() => onPriceSelect(data.priceStats.percentiles.p75)}
                    className="flex-1 px-3 py-2 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 text-sm rounded-lg transition-colors"
                  >
                    Usar P75 (premium)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Shipping Stats */}
          <div>
            <h3 className="font-medium text-white flex items-center gap-2 mb-4">
              <Truck size={18} className="text-blue-400" />
              Análise de Frete
            </h3>

            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">
                  Com Frete Grátis
                </span>
                <span className="text-xl font-bold text-white">
                  {data.shippingStats.freeShippingPercent.toFixed(0)}%
                </span>
              </div>
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">
                  Preço médio c/ frete grátis
                </span>
                <span className="text-xl font-bold text-green-400">
                  {formatCurrency(data.shippingStats.avgPriceWithFreeShipping)}
                </span>
              </div>
              <div className="p-4 bg-zinc-800 rounded-lg">
                <span className="text-sm text-zinc-400 block mb-1">
                  Preço médio s/ frete grátis
                </span>
                <span className="text-xl font-bold text-zinc-400">
                  {formatCurrency(data.shippingStats.avgPriceWithoutFreeShipping)}
                </span>
              </div>
            </div>
          </div>

          {/* Top Sellers */}
          {data.topSellers.length > 0 && (
            <div>
              <h3 className="font-medium text-white flex items-center gap-2 mb-4">
                <Users size={18} className="text-purple-400" />
                Principais Vendedores
              </h3>

              <div className="space-y-2">
                {data.topSellers.map((seller, index) => (
                  <div
                    key={seller.id}
                    className="flex items-center justify-between p-3 bg-zinc-800 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 flex items-center justify-center bg-zinc-700 rounded-full text-xs text-zinc-400">
                        {index + 1}
                      </span>
                      <span className="font-medium text-white">{seller.nickname}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-zinc-400">
                        {seller.listingCount} anúncios
                      </span>
                      <span className="text-zinc-300">
                        Média: {formatCurrency(seller.avgPrice)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Title Patterns */}
          {data.titlePatterns.length > 0 && (
            <div>
              <h3 className="font-medium text-white flex items-center gap-2 mb-4">
                <Package size={18} className="text-orange-400" />
                Palavras Mais Usadas
              </h3>

              <div className="flex flex-wrap gap-2">
                {data.titlePatterns.map((pattern) => (
                  <span
                    key={pattern.pattern}
                    className="px-3 py-1.5 bg-zinc-800 rounded-full text-sm text-zinc-300"
                  >
                    {pattern.pattern}
                    <span className="text-zinc-500 ml-1">({pattern.count})</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Recommendations */}
          {data.recommendations.length > 0 && (
            <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
              <h4 className="font-medium text-blue-400 mb-3 flex items-center gap-2">
                <TrendingUp size={18} />
                Recomendações
              </h4>
              <ul className="space-y-2">
                {data.recommendations.map((rec, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm text-zinc-300">
                    <span className="text-blue-400">•</span>
                    {rec}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
