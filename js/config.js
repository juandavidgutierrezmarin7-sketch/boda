// Estos dos valores NO son secretos: la URL y la clave "publishable" están hechas para ir en el navegador.
// La seguridad la ponen las políticas RLS de la base de datos (sql/01_schema.sql).
// Cógelos en Supabase > Project Settings > API (o "Connect").
// NUNCA pegues aquí la clave "secret" ni "service_role".
export const SUPABASE_URL = 'https://dbiadpkjvkfgsdgsdmqi.supabase.co';          // ej.: https://abcdxyz.supabase.co
export const SUPABASE_KEY = 'sb_publishable_J3LbL0PmGMYdVL9OBI391Q_WKSv3CY2'; // empieza por sb_publishable_...
