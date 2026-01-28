'use client';

import { useState, useEffect } from 'react';
import {
  Eye,
  ShoppingCart,
  TrendingUp,
  Package,
  Pause,
  Play,
  MoreHorizontal,
  Loader2,
  RefreshCw,
  Plus,
  Filter,
} from 'lucide-react';

interface Listing {
  id: string;
  title: string;
  price: number;
  thumbnail: string;
  status: string;
  available_quantity: number;
  sold_quantity: number;
  permalink: string;
}

interface ListingDashboardProps {
  onCreateListing?: () => void;
  onSelectListing?: (id: string) => void;
}

export function ListingDashboard({ onCreateListing, onSelectListing }: ListingDashboardProps) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [total, setTotal] = useState(0);

  useEffect(() => {
    loadListings();
  }, [filter]);

  const loadListings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') {
        params.set('status', filter);
      }
      params.set('limit', '50');

      const response = await fetch(`/api/ml/listings?${params}`);
      const data = await response.json();
      setListings(data.listings || []);
      setTotal(data.total || 0);
    } catch (error) {
      console.error('Error loading listings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (listingId: string, newStatus: 'active' | 'paused') => {
    try {
      await fetch(`/api/ml/listings/${listingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      loadListings();
    } catch (error) {
      console.error('Error updating listing:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <span className="px-2 py-1 text-xs bg-green-500/20 text-green-400 rounded-full">Ativo</span>;
      case 'paused':
        return <span className="px-2 py-1 text-xs bg-yellow-500/20 text-yellow-400 rounded-full">Pausado</span>;
      case 'closed':
        return <span className="px-2 py-1 text-xs bg-red-500/20 text-red-400 rounded-full">Encerrado</span>;
      default:
        return <span className="px-2 py-1 text-xs bg-zinc-500/20 text-zinc-400 rounded-full">{status}</span>;
    }
  };

  const stats = {
    active: listings.filter(l => l.status === 'active').length,
    paused: listings.filter(l => l.status === 'paused').length,
    totalStock: listings.reduce((sum, l) => sum + l.available_quantity, 0),
    totalSold: listings.reduce((sum, l) => sum + l.sold_quantity, 0),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Package size={20} className="text-blue-400" />
            Meus Anúncios
          </h2>
          <p className="text-sm text-zinc-500">
            {total} anúncios no total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadListings}
            className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 transition-colors"
          >
            <RefreshCw size={18} />
          </button>
          {onCreateListing && (
            <button
              onClick={onCreateListing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
            >
              <Plus size={18} />
              Criar Anúncio
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-zinc-800 rounded-lg">
          <div className="flex items-center gap-2 text-green-400 mb-1">
            <Play size={16} />
            <span className="text-sm">Ativos</span>
          </div>
          <span className="text-2xl font-bold text-white">{stats.active}</span>
        </div>
        <div className="p-4 bg-zinc-800 rounded-lg">
          <div className="flex items-center gap-2 text-yellow-400 mb-1">
            <Pause size={16} />
            <span className="text-sm">Pausados</span>
          </div>
          <span className="text-2xl font-bold text-white">{stats.paused}</span>
        </div>
        <div className="p-4 bg-zinc-800 rounded-lg">
          <div className="flex items-center gap-2 text-blue-400 mb-1">
            <Package size={16} />
            <span className="text-sm">Em Estoque</span>
          </div>
          <span className="text-2xl font-bold text-white">{stats.totalStock}</span>
        </div>
        <div className="p-4 bg-zinc-800 rounded-lg">
          <div className="flex items-center gap-2 text-emerald-400 mb-1">
            <ShoppingCart size={16} />
            <span className="text-sm">Vendidos</span>
          </div>
          <span className="text-2xl font-bold text-white">{stats.totalSold}</span>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2">
        <Filter size={16} className="text-zinc-500" />
        {(['all', 'active', 'paused'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
              filter === f
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {f === 'all' ? 'Todos' : f === 'active' ? 'Ativos' : 'Pausados'}
          </button>
        ))}
      </div>

      {/* Listings Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="animate-spin text-blue-400" size={32} />
        </div>
      ) : listings.length === 0 ? (
        <div className="text-center py-12">
          <Package size={48} className="mx-auto text-zinc-600 mb-4" />
          <p className="text-zinc-500">Nenhum anúncio encontrado</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {listings.map((listing) => (
            <div
              key={listing.id}
              className="bg-zinc-800 rounded-lg overflow-hidden hover:ring-1 hover:ring-zinc-700 transition-all"
            >
              {/* Image */}
              <div className="aspect-square bg-white p-4">
                <img
                  src={listing.thumbnail}
                  alt={listing.title}
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Info */}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-medium text-white text-sm line-clamp-2">
                    {listing.title}
                  </h4>
                  {getStatusBadge(listing.status)}
                </div>

                <p className="text-lg font-bold text-white mb-3">
                  R$ {listing.price.toFixed(2)}
                </p>

                <div className="flex items-center gap-4 text-xs text-zinc-400 mb-4">
                  <span className="flex items-center gap-1">
                    <Package size={12} />
                    {listing.available_quantity} em estoque
                  </span>
                  <span className="flex items-center gap-1">
                    <ShoppingCart size={12} />
                    {listing.sold_quantity} vendidos
                  </span>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onSelectListing?.(listing.id)}
                    className="flex-1 px-3 py-2 bg-zinc-700 hover:bg-zinc-600 text-white text-sm rounded-lg transition-colors"
                  >
                    Detalhes
                  </button>
                  {listing.status === 'active' ? (
                    <button
                      onClick={() => handleStatusChange(listing.id, 'paused')}
                      className="p-2 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 rounded-lg transition-colors"
                      title="Pausar"
                    >
                      <Pause size={16} />
                    </button>
                  ) : listing.status === 'paused' ? (
                    <button
                      onClick={() => handleStatusChange(listing.id, 'active')}
                      className="p-2 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded-lg transition-colors"
                      title="Ativar"
                    >
                      <Play size={16} />
                    </button>
                  ) : null}
                  <a
                    href={listing.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 bg-zinc-700 hover:bg-zinc-600 text-zinc-400 rounded-lg transition-colors"
                    title="Ver no ML"
                  >
                    <Eye size={16} />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
