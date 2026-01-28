'use client';

import { useState, useEffect } from 'react';
import {
  Link as LinkIcon,
  Loader2,
  LogOut,
  User,
  Award,
  Star,
  ShoppingBag,
  TrendingUp,
  AlertCircle,
  CheckCircle,
} from 'lucide-react';

interface SellerProfile {
  id: string;
  nickname: string;
  level: string;
  levelId: string;
  reputation: number;
  totalSales: number;
  accountAge: number;
  profilePicture?: string;
}

interface MLConnectionProps {
  onConnectionChange?: (connected: boolean, profile?: SellerProfile) => void;
  compact?: boolean;
}

const levelColors: Record<string, string> = {
  'Novo': 'text-zinc-400',
  'Bronze': 'text-orange-400',
  'Prata': 'text-zinc-300',
  'Ouro': 'text-yellow-400',
  'Platina': 'text-emerald-400',
};

export function MLConnection({ onConnectionChange, compact = false }: MLConnectionProps) {
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [profile, setProfile] = useState<SellerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkConnection();
  }, []);

  const checkConnection = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/ml/profile');
      const data = await response.json();

      if (data.connected && data.profile) {
        setConnected(true);
        setProfile(data.profile);
        onConnectionChange?.(true, data.profile);
      } else {
        setConnected(false);
        setProfile(null);
        onConnectionChange?.(false);
      }
    } catch (err) {
      console.error('Error checking ML connection:', err);
      setConnected(false);
      onConnectionChange?.(false);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => {
    window.location.href = '/api/auth/ml';
  };

  const handleDisconnect = async () => {
    if (!confirm('Deseja desconectar do Mercado Livre?')) return;

    try {
      await fetch('/api/ml/profile', { method: 'DELETE' });
      setConnected(false);
      setProfile(null);
      onConnectionChange?.(false);
    } catch (err) {
      console.error('Error disconnecting:', err);
    }
  };

  if (loading) {
    return (
      <div className={`flex items-center gap-2 ${compact ? '' : 'p-4 bg-zinc-800 rounded-lg'}`}>
        <Loader2 className="animate-spin text-zinc-400" size={20} />
        <span className="text-sm text-zinc-400">Verificando conexão...</span>
      </div>
    );
  }

  if (!connected) {
    return (
      <div className={compact ? '' : 'p-4 bg-zinc-800 rounded-lg'}>
        <button
          onClick={handleConnect}
          className="flex items-center gap-2 px-4 py-2 bg-yellow-500 hover:bg-yellow-600 text-black font-medium rounded-lg transition-colors"
        >
          <LinkIcon size={18} />
          Conectar Mercado Livre
        </button>
        {error && (
          <p className="mt-2 text-sm text-red-400 flex items-center gap-1">
            <AlertCircle size={14} />
            {error}
          </p>
        )}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/20 text-green-400 rounded-full text-sm">
          <CheckCircle size={14} />
          <span>{profile?.nickname}</span>
        </div>
        <button
          onClick={handleDisconnect}
          className="p-1.5 hover:bg-zinc-700 rounded-lg text-zinc-400 transition-colors"
          title="Desconectar"
        >
          <LogOut size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 bg-zinc-800 rounded-lg">
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <div className="w-12 h-12 rounded-full bg-zinc-700 flex items-center justify-center overflow-hidden">
          {profile?.profilePicture ? (
            <img
              src={profile.profilePicture}
              alt={profile.nickname}
              className="w-full h-full object-cover"
            />
          ) : (
            <User size={24} className="text-zinc-400" />
          )}
        </div>

        {/* Info */}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-white">{profile?.nickname}</span>
            <span className={`text-sm font-medium ${levelColors[profile?.level || 'Novo']}`}>
              {profile?.level}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-zinc-400">
            <div className="flex items-center gap-1">
              <Star size={14} className="text-yellow-400" />
              <span>{profile?.reputation}% reputação</span>
            </div>
            <div className="flex items-center gap-1">
              <ShoppingBag size={14} />
              <span>{profile?.totalSales} vendas</span>
            </div>
            <div className="flex items-center gap-1">
              <TrendingUp size={14} />
              <span>{profile?.accountAge} dias</span>
            </div>
          </div>
        </div>

        {/* Disconnect */}
        <button
          onClick={handleDisconnect}
          className="p-2 hover:bg-zinc-700 rounded-lg text-zinc-400 transition-colors"
          title="Desconectar"
        >
          <LogOut size={18} />
        </button>
      </div>

      <div className="mt-3 pt-3 border-t border-zinc-700 flex items-center gap-2">
        <CheckCircle size={14} className="text-green-400" />
        <span className="text-sm text-green-400">Conectado ao Mercado Livre</span>
      </div>
    </div>
  );
}
