/**
 * Mercado Livre OAuth2 Authentication Service
 */
import { MLCredential, MLCredentialDocument } from '@/models/MLCredential';
import connectDB from '@/lib/mongodb';

const ML_AUTH_URL = 'https://auth.mercadolivre.com.br/authorization';
const ML_TOKEN_URL = 'https://api.mercadolibre.com/oauth/token';
const ML_API_URL = 'https://api.mercadolibre.com';

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope: string;
  user_id: number;
  refresh_token: string;
}

interface MLUserProfile {
  id: number;
  nickname: string;
  registration_date: string;
  country_id: string;
  address: {
    city: string;
    state: string;
  };
  user_type: string;
  tags: string[];
  logo: string | null;
  points: number;
  site_id: string;
  permalink: string;
  seller_reputation: {
    level_id: string;
    power_seller_status: string | null;
    transactions: {
      canceled: number;
      completed: number;
      period: string;
      ratings: {
        negative: number;
        neutral: number;
        positive: number;
      };
      total: number;
    };
    metrics: {
      sales: {
        period: string;
        completed: number;
      };
      claims: {
        period: string;
        rate: number;
        value: number;
      };
      delayed_handling_time: {
        period: string;
        rate: number;
        value: number;
      };
      cancellations: {
        period: string;
        rate: number;
        value: number;
      };
    };
  };
  status: {
    site_status: string;
  };
}

export function getAuthUrl(state?: string): string {
  const clientId = process.env.ML_CLIENT_ID;
  const redirectUri = process.env.ML_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    throw new Error('ML_CLIENT_ID e ML_REDIRECT_URI são obrigatórios');
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
  });

  if (state) {
    params.set('state', state);
  }

  return `${ML_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCode(code: string): Promise<MLCredentialDocument> {
  const clientId = process.env.ML_CLIENT_ID;
  const clientSecret = process.env.ML_CLIENT_SECRET;
  const redirectUri = process.env.ML_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('Configuração ML incompleta');
  }

  // Exchange code for tokens
  const tokenResponse = await fetch(ML_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenResponse.ok) {
    const error = await tokenResponse.json();
    throw new Error(`Erro ao trocar código: ${error.message || error.error}`);
  }

  const tokens: TokenResponse = await tokenResponse.json();

  // Get user profile
  const profile = await fetchUserProfile(tokens.access_token);

  // Calculate expiration
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

  // Determine seller level
  const sellerLevel = mapSellerLevel(profile.seller_reputation?.level_id);

  // Calculate account age
  const registrationDate = new Date(profile.registration_date);
  const accountAge = Math.floor((Date.now() - registrationDate.getTime()) / (1000 * 60 * 60 * 24));

  // Calculate reputation percentage
  const transactions = profile.seller_reputation?.transactions;
  let reputation = 100;
  if (transactions && transactions.total > 0) {
    reputation = Math.round((transactions.ratings.positive / transactions.total) * 100);
  }

  await connectDB();

  // Upsert credential
  let credential = await MLCredential.findOne({ mlUserId: String(tokens.user_id) });

  if (credential) {
    credential.setTokens(tokens.access_token, tokens.refresh_token);
    credential.expiresAt = expiresAt;
    credential.nickname = profile.nickname;
    credential.sellerLevel = sellerLevel;
    credential.reputation = reputation;
    credential.totalSales = transactions?.completed || 0;
    credential.accountAge = accountAge;
    credential.profilePicture = profile.logo || undefined;
    await credential.save();
  } else {
    credential = new MLCredential({
      mlUserId: String(tokens.user_id),
      nickname: profile.nickname,
      expiresAt,
      sellerLevel,
      reputation,
      totalSales: transactions?.completed || 0,
      accountAge,
      profilePicture: profile.logo || undefined,
    });
    credential.setTokens(tokens.access_token, tokens.refresh_token);
    await credential.save();
  }

  return credential;
}

export async function refreshToken(credential: MLCredentialDocument): Promise<MLCredentialDocument> {
  const clientId = process.env.ML_CLIENT_ID;
  const clientSecret = process.env.ML_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Configuração ML incompleta');
  }

  const refreshTokenValue = credential.getRefreshToken();

  const tokenResponse = await fetch(ML_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshTokenValue,
    }),
  });

  if (!tokenResponse.ok) {
    const error = await tokenResponse.json();
    throw new Error(`Erro ao renovar token: ${error.message || error.error}`);
  }

  const tokens: TokenResponse = await tokenResponse.json();

  credential.setTokens(tokens.access_token, tokens.refresh_token);
  credential.expiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  await credential.save();

  return credential;
}

export async function getValidToken(): Promise<string | null> {
  await connectDB();

  const credential = await MLCredential.findOne().sort({ updatedAt: -1 });

  if (!credential) {
    return null;
  }

  if (credential.isExpired()) {
    try {
      const refreshed = await refreshToken(credential);
      return refreshed.getAccessToken();
    } catch (error) {
      console.error('Erro ao renovar token:', error);
      return null;
    }
  }

  if (credential.isExpiringSoon()) {
    // Refresh in background but return current token
    refreshToken(credential).catch(console.error);
  }

  return credential.getAccessToken();
}

export async function getCredential(): Promise<MLCredentialDocument | null> {
  await connectDB();
  return MLCredential.findOne().sort({ updatedAt: -1 });
}

export async function disconnectML(): Promise<void> {
  await connectDB();
  await MLCredential.deleteMany({});
}

async function fetchUserProfile(accessToken: string): Promise<MLUserProfile> {
  const response = await fetch(`${ML_API_URL}/users/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error('Erro ao buscar perfil do usuário');
  }

  return response.json();
}

function mapSellerLevel(levelId?: string): 'newbie' | 'bronze' | 'silver' | 'gold' | 'platinum' {
  if (!levelId) return 'newbie';

  const levelMap: Record<string, 'newbie' | 'bronze' | 'silver' | 'gold' | 'platinum'> = {
    '1_red': 'newbie',
    '2_orange': 'bronze',
    '3_yellow': 'silver',
    '4_light_green': 'gold',
    '5_green': 'platinum',
  };

  return levelMap[levelId] || 'newbie';
}
