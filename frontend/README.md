# Frontend Web — Angular 19 + Tailwind CSS

Interfaz web responsiva construida con **Angular 19**, **Tailwind CSS v3**, **Chart.js** y **SheetJS (`xlsx`)**, con diseño **Glassmorphism** (paneles de cristal esmerilado flotantes sobre gradientes verdes vibrantes), **switch** de **modo claro / oscuro** persistente y flujos de autenticación y administración listos para conectar con **Amazon Cognito** y el backend en Spring Boot.

## Funcionalidades incluidas

### Autenticación (`/auth/*`)
- **Iniciar sesión** (`/auth/login`): correo, contraseña con botón mostrar/ocultar, opción *Mantener sesión iniciada*, validaciones inline y redirección al panel principal.
- **Crear cuenta** (`/auth/register`): nombre completo, correo, indicador de fortaleza de contraseña y confirmación de contraseña.
- **Recuperar contraseña** (`/auth/forgot-password`): flujo en dos pasos (solicitud de código al correo + confirmación de código y nueva contraseña).

### Panel Principal con Barra Lateral (`/app/*`)
- **Gestión de Usuarios** (`/app/users`, ruta inicial post-login): CRUD completo (crear, editar, habilitar, deshabilitar, eliminar) con filtros por búsqueda/estado/rol, 12 usuarios de prueba y exportación real a **Excel (`.xlsx`)**.
- **Estadísticas Financieras** (`/app/finance`):
  - Gráfica de línea del **budget total disponible** a lo largo del tiempo (6 y 12 meses).
  - Lista de **gastos** (12 registros de prueba con nombre, categoría y monto, filtro y alta/eliminación en tiempo real).
  - Configuración de **ingreso manual o programado** (frecuencia semanal, quincenal o mensual).
  - Gráfica comparativa y tabla mensual de **egresos vs ingresos** de los últimos 12 meses.
- **Mi Perfil** (`/app/profile`): edición de datos personales, preferencias de tema claro/oscuro, estado de autenticación e historial de actividad reciente (10 registros de prueba).

### Almacenamiento S3 preparado (`S3StorageService` + `MediaUploadComponent`)
- **Configuración**: `src/environments/environment.ts` y `environment.prod.ts` definen `storage.basePath`, `maxFileSizeMb`, `acceptedTypes` (imágenes, videos y documentos) y `usePresignedUpload` (`false` en local vía multipart `/api/storage/upload`, `true` en producción directo a S3 mediante URL prefirmada `PUT`).
- **Seguridad**: `authTokenInterceptor` adjunta el JWT solo a llamadas dirigidas a `environment.apiUrl` para no invalidar firmas AWS SigV4 en URLs prefirmadas de S3.
- **Servicio y componente reutilizable**: `S3StorageService` (`upload`, `uploadFile`, `uploadViaPresignedUrl`, `listFiles`, `getPresignedUrl`, `downloadFile`, `deleteFile`) y `<app-media-upload />` con soporte drag & drop y barra de progreso.

## Ejecución local

Requisitos: **Node.js 20+ / 22+** y **npm**.

En Windows PowerShell (usando `npm.cmd` si las políticas de ejecución bloquean scripts `.ps1`):

```powershell
cd frontend
npm.cmd install
npm.cmd start
```

La aplicación quedará disponible en `http://localhost:4200/`.

## Compilación para producción y pruebas

```powershell
cd frontend
npm.cmd run build
npm.cmd test -- --watch=false --browsers=ChromeHeadless
```

Los artefactos estáticos se generan en `frontend/dist/frontend/browser/`, listos para desplegar en **Amazon S3 + CloudFront** o **AWS Amplify Hosting**.
