# Nexa Home · Paso 2: proyecto y autenticación

## 1. Crear el proyecto
```bash
npx create-next-app@latest nexa-home --ts --tailwind --app --src-dir --eslint --import-alias "@/*"
cd nexa-home
npm i @supabase/supabase-js @supabase/ssr zod server-only
```
Copia los archivos de este paquete respetando las rutas. Copia `.env.example` a `.env.local` y complétalo.
Si usas Next.js 16, renombra `src/middleware.ts` a `src/proxy.ts` y exporta la función como `proxy` (verifícalo en la documentación de tu versión).

## 2. Supabase
- Crea el proyecto en la región **South America (São Paulo)**.
- Local (recomendado para probar RLS): `npx supabase init && npx supabase start`, luego `npx supabase db reset`.
- Aplica `supabase/migrations/20261120000000_identity_rbac.sql`.

## 3. Configuración del panel (Authentication)
1. **Providers → Phone**: activa y conecta un proveedor SMS (p. ej. Twilio). Si el costo es un problema en el MVP, usa correo con OTP.
2. **Hooks → Custom Access Token**: selecciona `public.custom_access_token_hook`.
   Local: en `supabase/config.toml` agrega `[auth.hook.custom_access_token]` con `enabled = true` y `uri = "pg-functions://postgres/public/custom_access_token_hook"`.
3. **MFA**: habilita TOTP (obligatorio para administradores).
4. **Attack protection**: activa CAPTCHA (Turnstile/hCaptcha) y protección contra contraseñas filtradas si usas contraseñas.
5. **JWT expiry**: 900 a 3600 s. **Site URL** y **Redirect URLs**: solo tus dominios.
6. Desactiva los registros por correo si no los usas.

## 4. Primer administrador
Regístrate como cliente y ejecuta en el SQL Editor:
```sql
update public.profiles set role = 'admin' where id = '<tu-uuid>';
```
Luego inscribe TOTP. Mientras no tengas una sesión `aal2`, `is_admin()` devuelve falso.

## 5. Pruebas de aceptación del Paso 2
- Un usuario nuevo queda con `role = 'client'`.
- Un cliente que ejecuta `update profiles set role='admin'` recibe `permission denied`.
- Sin sesión, `/cliente` redirige a `/login`.
- Un cliente que entra a `/admin` o `/asistente` es redirigido a `/cliente`.
- Un admin sin `aal2` va a `/admin/mfa`.
- La respuesta incluye `Content-Security-Policy` y `Strict-Transport-Security`.
- `audit_logs` rechaza UPDATE y DELETE.

Pendiente: pruebas automáticas de RLS (pgTAP) y límite de tasa propio (p. ej. Upstash) para el envío de OTP.
