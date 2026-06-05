import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Add a warning so the developer knows why queries will fail if keys are not set
const isPlaceholder = supabaseUrl.includes('your-project-id') || !supabaseUrl || !supabaseAnonKey;

if (isPlaceholder && typeof window !== 'undefined') {
  console.warn(
    'Supabase configuration: Please set valid NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in your .env.local file.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
