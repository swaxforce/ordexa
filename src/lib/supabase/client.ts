import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/supabase'

/** Yalnız tarayıcıda kullanılır. Sunucu tarafı için '@/lib/supabase/server'. */
export const createClient = () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY tanımlı değil (.env.local).')
  }

  return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
}
