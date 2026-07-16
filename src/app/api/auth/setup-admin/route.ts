import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/client';
import { executeQuery } from '@/lib/db/services/base';

/**
 * Ensure admin profile exists for the given cafe
 * Creates admin profile if it doesn't exist
 */
async function ensureAdminProfile(cafeId: string, email = 'admin@admin.com', password = 'admin123') {
  const supabase = createClient();
  
  try {
    // Check if admin profile already exists for this cafe
    let existingProfile: { id: string } | null = null;
    try {
      existingProfile = await executeQuery<{ id: string }>(
        supabase
          .from('profiles')
          .select('id')
          .eq('cafe_id', cafeId)
          .eq('email', email)
          .single()
      );
    } catch (error) {
      // Profile doesn't exist, will create new one
      existingProfile = null;
    }

    if (existingProfile) {
      return { 
        success: true, 
        message: 'Admin profile already exists for this cafe',
        profileId: existingProfile.id
      };
    }

    // Create admin profile using the custom authentication system
    const newProfile = await executeQuery<any>(
      supabase
        .from('profiles')
        .insert({
          id: crypto.randomUUID(),
          email: email,
          full_name: 'Admin',
          role: 'admin',
          cafe_id: cafeId,
          password: password,
          is_active: true,
          first_login: false
        })
        .select()
        .single()
    );

    if (!newProfile) {
      throw new Error('Profile creation failed');
    }

    // Update cafe initial_password to match admin password
    await executeQuery(
      supabase
        .from('cafes')
        .update({ initial_password: password })
        .eq('id', cafeId)
        .select()
        .single()
    );

    return { 
      success: true, 
      message: 'Admin user created successfully',
      profileId: newProfile.id
    };

  } catch (error) {
    console.error('Ensure admin profile error:', error);
    throw error;
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { cafeId, email = 'admin@admin.com', password = 'admin123' } = body;

    if (!cafeId) {
      return NextResponse.json({ error: 'cafeId is required' }, { status: 400 });
    }

    const result = await ensureAdminProfile(cafeId, email, password);

    return NextResponse.json({ 
      ...result,
      cafeId,
      loginInfo: {
        email: email,
        password: password
      }
    });

  } catch (error) {
    console.error('Setup admin error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Return user-friendly error message
    return NextResponse.json({ 
      error: 'Admin profili oluşturulamadı, lütfen veritabanı bağlantısını kontrol edin',
      details: errorMessage
    }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const cafeId = url.searchParams.get('cafeId');

  if (!cafeId) {
    return NextResponse.json({ error: 'cafeId is required' }, { status: 400 });
  }

  return POST(new Request(request.url, {
    method: 'POST',
    body: JSON.stringify({ cafeId })
  }));
}
