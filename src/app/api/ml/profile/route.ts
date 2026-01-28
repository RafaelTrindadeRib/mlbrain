/**
 * ML Seller Profile API
 */
import { NextResponse } from 'next/server';
import { getSellerProfile } from '@/services/mercadolivre';
import { getCredential, disconnectML } from '@/services/mlAuth';

export async function GET() {
  try {
    const credential = await getCredential();

    if (!credential) {
      return NextResponse.json(
        { connected: false, message: 'Não conectado ao Mercado Livre' },
        { status: 401 }
      );
    }

    const profile = await getSellerProfile();

    return NextResponse.json({
      connected: true,
      profile,
    });
  } catch (error: any) {
    console.error('Error fetching profile:', error);
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar perfil' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await disconnectML();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Erro ao desconectar' },
      { status: 500 }
    );
  }
}
