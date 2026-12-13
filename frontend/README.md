# Frontend Web — Angular 19 + Tailwind CSS + FinOps UI

Aplicación web SPA construida con **Angular 19**, **Tailwind CSS v3**, **Chart.js**, **SheetJS (`xlsx`)** y **AWS Amplify Auth (`aws-amplify`)**. Implementa un diseño **Glassmorphism** con **modo claro/oscuro**, **selector dinámico de color de acento**, conversión **multimoneda en vivo (`USD`, `EUR`, `MXN`)** y soporte **bilingüe (`ES` / `EN`)**, manteniendo toda la persistencia en el backend MySQL (sin `localStorage` ni `sessionStorage`).

---

## Módulos y rutas (`/auth/*` y `/app/*`)

### Autenticación pública (`/auth/*`, con `AuthLayoutComponent`)
- **Iniciar sesión** (`/auth/login`): acceso con AWS Cognito (`email` + contraseña) o modo demo local cuando Cognito no está configurado, con selector compacto de moneda e idioma en la cabecera.
- **Crear cuenta** (`/auth/register`): registro con indicador visual de cumplimiento de política Cognito (8+ caracteres, mayúscula, minúscula, número y carácter especial), confirmación por código de correo y registro inmediato en MySQL (`/api/public/register`).
- **Recuperar contraseña** (`/auth/forgot-password`): flujo en dos pasos (envío de código + confirmación de nueva contraseña).

### Panel principal (`/app/*`, protegido por `authGuard`)
- **Onboarding FinOps** (`/app/onboarding`): configuración inicial del centro de costos, presupuesto mensual, ciclo, alertas (`80%` / `100%`) y selección de al menos 2 servicios AWS contemplados. Redirige aquí automáticamente (`onboardingGuard`) hasta completar la configuración inicial.
- **Radar de Fugas** (`/app/radar`):
  - Carga drag & drop CSV/JSON únicamente para los servicios seleccionados en el onboarding.
  - 4 KPIs ejecutivos, barra de progreso de remediación y tarjetas del **Top Hallazgos FinOps** (ocultas cuando la operación es óptima / 0 anomalías) con consulta SQL Athena copiable, comando AWS CLI y cambio de estado (`Pendiente` / `En progreso` / `Resuelto`).
  - 3 gráficas reactivas `Chart.js` (Tendencia diaria Mediana + MAD, Costo vs Desperdicio por servicio/entorno y Desglose por categoría) más tabla filtrable y buscable de recursos evaluados.
- **Presupuesto Cloud** (`/app/finance`):
  - KPIs de presupuesto disponible, mensual, gasto del periodo y fuga pendiente vs ahorro recuperado desde el Radar.
  - Gráfica de línea acumulada (Presupuesto vs Gasto real vs Forecast), gráfica/tabla comparativa mensual, registro de créditos/umbrales y alta/eliminación de partidas manuales de gasto AWS.
- **Glosario FinOps** (`/app/glossary`): 17 fichas técnicas completamente bilingües (`es` / `en`) sobre causas de fuga de los 10 servicios AWS, columnas del esquema CSV FOCUS y conceptos estadísticos/FinOps (`Mediana + MAD`, `Anomaly Score`, umbrales), con buscador y copia de comandos AWS CLI.
- **Gestión de Usuarios** (`/app/users`, solo `ADMIN` vía `adminGuard`): directorio sincronizado con MySQL con CRUD completo (crear, editar, habilitar/deshabilitar, eliminar), filtros por rol/estado y exportación real a **Excel (`.xlsx`)**.
- **Mi Perfil** (`/app/profile`): edición de perfil (`fullName`, `phone`, `bio`), preferencias de **moneda (`USD`/`EUR`/`MXN`)** e **idioma (`es`/`en`)**, apariencia (switch claro/oscuro + color de acento Glassmorphism con 6 presets y selector HEX), selector de rol de prueba (`USER` / `ADMIN`) y bloque de **Actividad reciente** traducida al instante con montos convertidos a la moneda activa.

---

## Servicios core y arquitectura

| Servicio / Archivo | Responsabilidad |
| :--- | :--- |
| `AuthService` & `AuthSessionStore` | Login/registro/recuperación con AWS Amplify Cognito, sincronización de perfil con `/api/users/me/sync` y sesión reactiva en memoria |
| `authTokenInterceptor` | Adjunta `Authorization: Bearer <token>` a llamadas dirigidas a `environment.apiUrl` (omitiendo URLs prefirmadas de S3) y la cabecera `Accept-Language` |
| `CurrencyService` | Carga tasas vigentes desde `GET /api/public/exchange-rates`, convierte desde `USD` para mostrar (`formatFromUsd`, `convertFromUsd`) y regresa formularios a `USD` (`convertToUsd`) |
| `I18nService` & `TranslatePipe` (`\| t`) | Cambio reactivo `es` / `en`, diccionarios en `translations.ts`, persistencia vía `PATCH /api/users/me/preferences` e hidratación desde perfil |
| `ThemeService` & `AccentPickerComponent` | Alternancia claro/oscuro y personalización de variables CSS Glassmorphism + paletas `Chart.js` sincronizadas con MySQL |
| `RadarService` & `FinanceService` | Comunicación con `/api/radar/*` y `/api/finance/*`, recarga automática de hallazgos al cambiar idioma y cálculo en vivo de ahorro recuperado |
| `S3StorageService` & `MediaUploadComponent` | Carga/listado/descarga/borrado en S3 (vía multipart `/api/storage/upload` o URL prefirmada `PUT`) |

---

## Ejecución local

Requisitos: **Node.js 20+ / 22+** y **npm**.

```powershell
cd frontend
npm.cmd install
npm.cmd start
```

La aplicación queda disponible en `http://localhost:4200/` (apuntando al backend en `http://localhost:8081/api` según `src/environments/environment.ts`).

---

## Compilación y validación

```powershell
cd frontend
# Compilación de producción (artefactos en frontend/dist/frontend/)
npm.cmd run build

# Verificación de tipos TypeScript incluyendo pruebas unitarias (*.spec.ts)
npx.cmd tsc --noEmit -p tsconfig.spec.json

# Ejecución de pruebas unitarias Karma/Jasmine
npm.cmd test -- --watch=false --browsers=ChromeHeadless
```
