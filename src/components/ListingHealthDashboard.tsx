'use client';

import { useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  ChevronRight,
  Eye,
  Loader2,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  XCircle,
  Lightbulb,
} from 'lucide-react';

interface HealthIssue {
  type: 'critical' | 'warning' | 'tip';
  field: string;
  message: string;
  howToFix: string;
}

interface ListingHealth {
  mlId: string;
  title: string;
  thumbnail: string;
  price: number;
  status: string;
  healthScore: number;
  issues: HealthIssue[];
}

interface HealthStats {
  totalListings: number;
  avgScore: number;
  criticalIssues: number;
  warnings: number;
  tips: number;
}

interface ListingHealthDashboardProps {
  onSelectListing?: (mlId: string) => void;
}

const issueIcons = {
  critical: XCircle,
  warning: AlertTriangle,
  tip: Lightbulb,
};

const issueColors = {
  critical: 'text-red-400 bg-red-500/10',
  warning: 'text-yellow-400 bg-yellow-500/10',
  tip: 'text-blue-400 bg-blue-500/10',
};

function getScoreColor(score: number): string {
  if (score >= 90) return 'text-green-400';
  if (score >= 75) return 'text-blue-400';
  if (score >= 60) return 'text-yellow-400';
  if (score >= 40) return 'text-orange-400';
  return 'text-red-400';
}

function getScoreBgColor(score: number): string {
  if (score >= 90) return 'bg-green-500';
  if (score >= 75) return 'bg-blue-500';
  if (score >= 60) return 'bg-yellow-500';
  if (score >= 40) return 'bg-orange-500';
  return 'bg-red-500';
}

function getScoreLabel(score: number): string {
  if (score >= 90) return 'Excelente';
  if (score >= 75) return 'Bom';
  if (score >= 60) return 'Regular';
  if (score >= 40) return 'Precisa Melhorar';
  return 'Crítico';
}

export function ListingHealthDashboard({ onSelectListing }: ListingHealthDashboardProps) {
  const [listings, setListings] = useState<ListingHealth[]>([]);
  const [stats, setStats] = useState<HealthStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [expandedListing, setExpandedListing] = useState<string | null>(null);

  useEffect(() => {
    loadListings();
  }, []);

  const loadListings = async () => {
    setLoading(true);
    try {
      // Fetch listings with health analysis
      const response = await fetch('/api/ml/listings?sync=true&limit=20');
      const data = await response.json();

      // Analyze health for each listing
      const listingsWithHealth: ListingHealth[] = [];
      let totalScore = 0;
      let criticalCount = 0;
      let warningCount = 0;
      let tipCount = 0;

      for (const listing of data.listings || []) {
        try {
          const healthResponse = await fetch(
            `/api/ml/listings/${listing.id}?health=true`
          );
          const healthData = await healthResponse.json();

          const health: ListingHealth = {
            mlId: listing.id,
            title: listing.title,
            thumbnail: listing.thumbnail,
            price: listing.price,
            status: listing.status,
            healthScore: healthData.health?.score || 50,
            issues: healthData.health?.issues || [],
          };

          listingsWithHealth.push(health);
          totalScore += health.healthScore;

          health.issues.forEach(issue => {
            if (issue.type === 'critical') criticalCount++;
            if (issue.type === 'warning') warningCount++;
            if (issue.type === 'tip') tipCount++;
          });
        } catch {
          // Skip listings that fail to analyze
        }
      }

      setListings(listingsWithHealth);
      setStats({
        totalListings: listingsWithHealth.length,
        avgScore: listingsWithHealth.length > 0
          ? Math.round(totalScore / listingsWithHealth.length)
          : 0,
        criticalIssues: criticalCount,
        warnings: warningCount,
        tips: tipCount,
      });
    } catch (error) {
      console.error('Error loading listings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    await loadListings();
    setSyncing(false);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader2 className="animate-spin text-blue-400 mb-4" size={32} />
        <p className="text-zinc-400">Analisando seus anúncios...</p>
      </div>
    );
  }

  if (listings.length === 0) {
    return (
      <div className="text-center py-12">
        <ShoppingBag size={48} className="mx-auto text-zinc-600 mb-4" />
        <h3 className="text-lg font-medium text-zinc-300 mb-2">
          Nenhum anúncio encontrado
        </h3>
        <p className="text-sm text-zinc-500">
          Conecte sua conta do Mercado Livre para analisar seus anúncios
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Stats */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Activity size={20} className="text-blue-400" />
            Saúde dos Anúncios
          </h2>
          <p className="text-sm text-zinc-500">
            {stats?.totalListings} anúncios analisados
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors"
        >
          <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Score Overview */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Average Score */}
          <div className="p-4 bg-zinc-800 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <div className={`w-3 h-3 rounded-full ${getScoreBgColor(stats.avgScore)}`} />
              <span className="text-sm text-zinc-400">Score Médio</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className={`text-2xl font-bold ${getScoreColor(stats.avgScore)}`}>
                {stats.avgScore}
              </span>
              <span className="text-sm text-zinc-500">/ 100</span>
            </div>
            <p className="text-xs text-zinc-500 mt-1">{getScoreLabel(stats.avgScore)}</p>
          </div>

          {/* Critical Issues */}
          <div className="p-4 bg-zinc-800 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <XCircle size={16} className="text-red-400" />
              <span className="text-sm text-zinc-400">Críticos</span>
            </div>
            <span className="text-2xl font-bold text-red-400">{stats.criticalIssues}</span>
            <p className="text-xs text-zinc-500 mt-1">problemas urgentes</p>
          </div>

          {/* Warnings */}
          <div className="p-4 bg-zinc-800 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={16} className="text-yellow-400" />
              <span className="text-sm text-zinc-400">Alertas</span>
            </div>
            <span className="text-2xl font-bold text-yellow-400">{stats.warnings}</span>
            <p className="text-xs text-zinc-500 mt-1">podem melhorar</p>
          </div>

          {/* Tips */}
          <div className="p-4 bg-zinc-800 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <Lightbulb size={16} className="text-blue-400" />
              <span className="text-sm text-zinc-400">Dicas</span>
            </div>
            <span className="text-2xl font-bold text-blue-400">{stats.tips}</span>
            <p className="text-xs text-zinc-500 mt-1">oportunidades</p>
          </div>
        </div>
      )}

      {/* Listings List */}
      <div className="space-y-3">
        {listings
          .sort((a, b) => a.healthScore - b.healthScore)
          .map((listing) => {
            const isExpanded = expandedListing === listing.mlId;

            return (
              <div
                key={listing.mlId}
                className="bg-zinc-800 rounded-lg overflow-hidden"
              >
                {/* Listing Header */}
                <button
                  onClick={() => setExpandedListing(isExpanded ? null : listing.mlId)}
                  className="w-full p-4 flex items-center gap-4 hover:bg-zinc-700/50 transition-colors text-left"
                >
                  {/* Thumbnail */}
                  <img
                    src={listing.thumbnail}
                    alt={listing.title}
                    className="w-16 h-16 object-contain bg-white rounded-lg"
                  />

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-white truncate">{listing.title}</h4>
                    <p className="text-sm text-zinc-400">
                      R$ {listing.price.toFixed(2)}
                    </p>
                    {listing.issues.length > 0 && (
                      <div className="flex items-center gap-2 mt-1">
                        {listing.issues.filter(i => i.type === 'critical').length > 0 && (
                          <span className="text-xs text-red-400">
                            {listing.issues.filter(i => i.type === 'critical').length} críticos
                          </span>
                        )}
                        {listing.issues.filter(i => i.type === 'warning').length > 0 && (
                          <span className="text-xs text-yellow-400">
                            {listing.issues.filter(i => i.type === 'warning').length} alertas
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Score */}
                  <div className="text-right">
                    <div className={`text-2xl font-bold ${getScoreColor(listing.healthScore)}`}>
                      {listing.healthScore}
                    </div>
                    <div className="text-xs text-zinc-500">/ 100</div>
                  </div>

                  <ChevronRight
                    size={20}
                    className={`text-zinc-500 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                  />
                </button>

                {/* Expanded Issues */}
                {isExpanded && listing.issues.length > 0 && (
                  <div className="px-4 pb-4 space-y-2">
                    {listing.issues.map((issue, index) => {
                      const Icon = issueIcons[issue.type];
                      const colors = issueColors[issue.type];

                      return (
                        <div
                          key={index}
                          className={`p-3 rounded-lg ${colors}`}
                        >
                          <div className="flex items-start gap-2">
                            <Icon size={16} className="mt-0.5 flex-shrink-0" />
                            <div>
                              <p className="font-medium">{issue.message}</p>
                              <p className="text-sm opacity-80 mt-1">{issue.howToFix}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      onClick={() => onSelectListing?.(listing.mlId)}
                      className="w-full mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
                    >
                      Abrir no Chat
                    </button>
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
