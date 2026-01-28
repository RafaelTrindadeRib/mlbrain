'use client';

import { useState, useEffect } from 'react';
import { Brain, Database, MessageSquare, Plus, List, ShoppingBag, Activity, Users, Link as LinkIcon } from 'lucide-react';
import { SourceForm } from '@/components/SourceForm';
import { SourceList } from '@/components/SourceList';
import { Chat } from '@/components/Chat';
import { MLConnection } from '@/components/MLConnection';
import { ListingDashboard } from '@/components/ListingDashboard';
import { ListingHealthDashboard } from '@/components/ListingHealthDashboard';
import { CompetitorAnalysis } from '@/components/CompetitorAnalysis';
import { ListingBuilder } from '@/components/ListingBuilder';

type Tab = 'chat' | 'listings' | 'health' | 'competitors' | 'add' | 'sources';

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('chat');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [mlConnected, setMLConnected] = useState(false);
  const [showListingBuilder, setShowListingBuilder] = useState(false);
  const [builderImageUrl, setBuilderImageUrl] = useState<string | undefined>();

  // Check for ML callback params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('ml_connected') === 'true') {
      setMLConnected(true);
      // Clean URL
      window.history.replaceState({}, '', '/');
    }
    if (params.get('ml_error')) {
      console.error('ML connection error:', params.get('ml_error'));
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const handleSourceAdded = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleMLConnectionChange = (connected: boolean) => {
    setMLConnected(connected);
  };

  const handleCreateListing = (imageUrl?: string) => {
    setBuilderImageUrl(imageUrl);
    setShowListingBuilder(true);
  };

  const handleListingPublished = (listing: any) => {
    console.log('Listing published:', listing);
    setShowListingBuilder(false);
    setBuilderImageUrl(undefined);
    // Switch to listings tab
    setActiveTab('listings');
  };

  const tabs = [
    { id: 'chat' as Tab, label: 'Chat', icon: MessageSquare },
    { id: 'listings' as Tab, label: 'Anúncios', icon: ShoppingBag, requiresML: true },
    { id: 'health' as Tab, label: 'Saúde', icon: Activity, requiresML: true },
    { id: 'competitors' as Tab, label: 'Concorrentes', icon: Users },
    { id: 'add' as Tab, label: 'Base', icon: Plus },
    { id: 'sources' as Tab, label: 'Fontes', icon: List },
  ];

  return (
    <div className="min-h-screen bg-zinc-950">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-900/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                <Brain size={24} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">MLBrain</h1>
                <p className="text-xs text-zinc-500">IA Assistente de Vendas no Mercado Livre</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <MLConnection
                onConnectionChange={handleMLConnectionChange}
                compact
              />
              <div className="flex items-center gap-2 text-sm text-zinc-500">
                <Database size={16} />
                <span>RAG</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="border-b border-zinc-800 bg-zinc-900/30">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const disabled = tab.requiresML && !mlConnected;

              return (
                <button
                  key={tab.id}
                  onClick={() => !disabled && setActiveTab(tab.id)}
                  disabled={disabled}
                  className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'text-blue-400 border-blue-400'
                      : disabled
                        ? 'text-zinc-600 border-transparent cursor-not-allowed'
                        : 'text-zinc-400 border-transparent hover:text-zinc-200'
                  }`}
                >
                  <Icon size={18} />
                  {tab.label}
                  {disabled && (
                    <LinkIcon size={12} className="text-zinc-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {activeTab === 'chat' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Assistente MLBrain</h2>
                <p className="text-sm text-zinc-500">
                  Pergunte sobre estratégias, analise concorrentes, crie anúncios
                </p>
              </div>
              {mlConnected && (
                <button
                  onClick={() => handleCreateListing()}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  <Plus size={16} />
                  Criar Anúncio
                </button>
              )}
            </div>
            <Chat
              onImageAnalyzed={mlConnected ? handleCreateListing : undefined}
            />
          </div>
        )}

        {activeTab === 'listings' && (
          <ListingDashboard
            onCreateListing={() => handleCreateListing()}
            onSelectListing={(id) => console.log('Selected listing:', id)}
          />
        )}

        {activeTab === 'health' && (
          <ListingHealthDashboard
            onSelectListing={(mlId) => console.log('Selected listing:', mlId)}
          />
        )}

        {activeTab === 'competitors' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Análise de Concorrentes</h2>
              <p className="text-sm text-zinc-500">
                Busque produtos e analise preços, vendedores e tendências
              </p>
            </div>
            <CompetitorAnalysis />
          </div>
        )}

        {activeTab === 'add' && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-white">Adicionar à Base de Conhecimento</h2>
              <p className="text-sm text-zinc-500">
                Adicione transcrições de vídeos ou links de páginas para alimentar a IA
              </p>
            </div>
            <div className="p-6 bg-zinc-900 border border-zinc-800 rounded-xl">
              <SourceForm onSuccess={handleSourceAdded} />
            </div>
          </div>
        )}

        {activeTab === 'sources' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">Fontes de Conhecimento</h2>
                <p className="text-sm text-zinc-500">
                  Todas as fontes adicionadas à base de conhecimento
                </p>
              </div>
              <button
                onClick={() => setActiveTab('add')}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
              >
                <Plus size={16} />
                Adicionar
              </button>
            </div>
            <SourceList refreshTrigger={refreshTrigger} />
          </div>
        )}
      </main>

      {/* Listing Builder Modal */}
      {showListingBuilder && (
        <ListingBuilder
          imageUrl={builderImageUrl}
          onClose={() => {
            setShowListingBuilder(false);
            setBuilderImageUrl(undefined);
          }}
          onPublished={handleListingPublished}
        />
      )}

      {/* Footer */}
      <footer className="border-t border-zinc-800 py-6 mt-12">
        <div className="max-w-6xl mx-auto px-4 text-center text-sm text-zinc-600">
          MLBrain - IA Assistente de Vendas para Mercado Livre
        </div>
      </footer>
    </div>
  );
}
