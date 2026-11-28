export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isConfigured = Boolean(supabaseUrl && supabaseKey);

export function screenshotUrl(path: string) {
  return `${supabaseUrl}/storage/v1/object/public/screenshots/${path}`;
}
