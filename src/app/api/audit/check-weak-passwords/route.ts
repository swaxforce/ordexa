import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET() {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('cafes')
    .select('id, slug, name, created_at, initial_password')
    .eq('initial_password', '123456');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ 
    count: data?.length || 0, 
    cafes: data || [] 
  });
}
