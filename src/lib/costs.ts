/**
 * Tracking de custos da OpenAI
 */

// Preços em USD por 1M tokens (Janeiro 2025)
export const PRICING = {
  'text-embedding-3-small': {
    input: 0.02,
  },
  'gpt-4o-mini': {
    input: 0.15,
    output: 0.60,
  },
  'gpt-4o': {
    input: 2.50,
    output: 10.00,
  },
  'whisper-1': {
    input: 0.006, // per minute
  },
} as const;

interface UsageEntry {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  timestamp: Date;
  operation: string;
}

class CostTracker {
  private usage: UsageEntry[] = [];
  private sessionStart: Date = new Date();

  track(
    model: keyof typeof PRICING,
    inputTokens: number,
    outputTokens: number = 0,
    operation: string = 'unknown'
  ): number {
    const pricing = PRICING[model];
    let cost = 0;

    if ('input' in pricing) {
      cost += (inputTokens / 1_000_000) * pricing.input;
    }
    if ('output' in pricing && outputTokens > 0) {
      cost += (outputTokens / 1_000_000) * pricing.output;
    }

    this.usage.push({
      model,
      inputTokens,
      outputTokens,
      cost,
      timestamp: new Date(),
      operation,
    });

    return cost;
  }

  getSessionCost(): number {
    return this.usage.reduce((acc, entry) => acc + entry.cost, 0);
  }

  getSessionStats(): {
    totalCost: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    operationCount: number;
    byOperation: Record<string, { count: number; cost: number }>;
  } {
    const byOperation: Record<string, { count: number; cost: number }> = {};

    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    for (const entry of this.usage) {
      totalInputTokens += entry.inputTokens;
      totalOutputTokens += entry.outputTokens;

      if (!byOperation[entry.operation]) {
        byOperation[entry.operation] = { count: 0, cost: 0 };
      }
      byOperation[entry.operation].count++;
      byOperation[entry.operation].cost += entry.cost;
    }

    return {
      totalCost: this.getSessionCost(),
      totalInputTokens,
      totalOutputTokens,
      operationCount: this.usage.length,
      byOperation,
    };
  }

  estimateRemainingBudget(budgetUSD: number = 10): {
    remaining: number;
    percentUsed: number;
    estimatedQueriesLeft: number;
  } {
    const used = this.getSessionCost();
    const remaining = Math.max(0, budgetUSD - used);

    // Estima custo médio por query de chat (embedding + chat)
    const avgQueryCost = 0.0005; // ~$0.0005 por query típica

    return {
      remaining,
      percentUsed: (used / budgetUSD) * 100,
      estimatedQueriesLeft: Math.floor(remaining / avgQueryCost),
    };
  }

  reset(): void {
    this.usage = [];
    this.sessionStart = new Date();
  }
}

export const costTracker = new CostTracker();

/**
 * Estima tokens de um texto (aproximação)
 */
export function estimateTokens(text: string): number {
  // Aproximação: 1 token ≈ 4 caracteres em português
  return Math.ceil(text.length / 4);
}
