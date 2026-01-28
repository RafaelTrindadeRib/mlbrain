/**
 * OAuth2 Callback - Exchange code for tokens
 */
import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode } from '@/services/mlAuth';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    // Redirect to home with error
    const redirectUrl = new URL('/', request.url);
    redirectUrl.searchParams.set('ml_error', error);
    return NextResponse.redirect(redirectUrl);
  }

  if (!code) {
    const redirectUrl = new URL('/', request.url);
    redirectUrl.searchParams.set('ml_error', 'missing_code');
    return NextResponse.redirect(redirectUrl);
  }

  try {
    await exchangeCode(code);

    // Redirect to home with success
    const redirectUrl = new URL('/', request.url);
    redirectUrl.searchParams.set('ml_connected', 'true');
    return NextResponse.redirect(redirectUrl);
  } catch (error: any) {
    console.error('OAuth callback error:', error);

    const redirectUrl = new URL('/', request.url);
    redirectUrl.searchParams.set('ml_error', 'exchange_failed');
    return NextResponse.redirect(redirectUrl);
  }
}
