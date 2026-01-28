/**
 * OAuth2 Start - Redirect to Mercado Livre
 */
import { NextResponse } from 'next/server';
import { getAuthUrl } from '@/services/mlAuth';

export async function GET() {
  try {
    const authUrl = getAuthUrl();
    return NextResponse.redirect(authUrl);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Erro ao iniciar autenticação' },
      { status: 500 }
    );
  }
}
