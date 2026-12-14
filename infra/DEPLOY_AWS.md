# Guía de Despliegue y Pruebas en AWS — Radar FinOps de Fugas en Nube

Esta guía detalla paso a paso cómo desplegar cada componente del proyecto en **AWS (`us-east-2` / Ohio)** y cómo verificar el flujo completo en nube.

> [!IMPORTANT]
> **Recomendación de seguridad**: No utilices `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` estáticas en producción ni subas credenciales reales a Git. Si ya pegaste llaves en `.env.example`, **rótalas en IAM** y asigna un **IAM Role** directamente a AWS App Runner / ECS y a AWS Lambda.

---

## Arquitectura a desplegar

| Componente del Repo | Servicio AWS | Rol / Función |
| :--- | :--- | :--- |
| `sample-data/` + datasets | **Amazon S3** | Data Lake (`raw/`, `curated/`, `athena-results/`) |
| `lambdas/etl_normalizer/` | **AWS Lambda (Python 3.12)** | Trigger automático `s3:ObjectCreated` en `raw/` → NDJSON FOCUS en `curated/` |
| `infra/athena/` | **AWS Glue + Amazon Athena** | Base `cloud_finops_radar_db`, tabla `cloud_usage_curated` y vista `vw_cloud_finops_efficiency` |
| Síntesis ejecutiva IA | **Amazon Bedrock** | Claude 3.5 Haiku (`us.anthropic.claude-3-5-haiku-20241022-v1:0`) |
| `backend/` (Java 21) | **Amazon ECR + AWS App Runner** (o ECS Fargate) | API Spring Boot 3.4 (puerto `8081`), conectada a **RDS MySQL** y **Cognito** |
| `frontend/` (Angular 19) | **AWS Amplify Hosting** (o S3 + CloudFront) | SPA Glassmorphism con proxy `/api/*` → App Runner |
| Autenticación | **Amazon Cognito** | User Pool `us-east-2_trFQhGx0Q` (OAuth2 JWT) |

---

## Opción rápida (Automatizada desde AWS CloudShell)

Si no tienes `aws` CLI ni `docker` instalados en Windows, abre **AWS CloudShell** en la consola de AWS (región **`us-east-2`**), clona tu repositorio y ejecuta:

```bash
export AWS_REGION="us-east-2"
export S3_BUCKET="radar-fugas-hackathon-cf-2026"
export ECR_REPO="radar-finops-backend"
export LAMBDA_NAME="radar-finops-etl-normalizer"

# Ejecutar todo en orden (o por partes: s3, iam, lambda, athena, backend, frontend)
bash infra/deploy/deploy-aws.sh s3
bash infra/deploy/deploy-aws.sh iam
bash infra/deploy/deploy-aws.sh lambda
bash infra/deploy/deploy-aws.sh athena
bash infra/deploy/deploy-aws.sh backend
```

---

## Despliegue paso a paso por servicio

### Paso 1 — Amazon S3 (Data Lake FinOps)
1. Abre **Amazon S3** en `us-east-2` y verifica o crea el bucket `radar-fugas-hackathon-cf-2026`.
2. Crea los prefijos (carpetas): `raw/`, `curated/`, `athena-results/`.
3. En **Permissions → Cross-origin resource sharing (CORS)**, agrega:
   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
       "AllowedOrigins": ["https://TU-DOMINIO-FRONTEND.amplifyapp.com", "http://localhost:4200"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

### Paso 2 — Roles IAM (Mínimo Privilegio)
1. Toma `infra/iam/radar-iam-policy.json` y reemplaza `TU_BUCKET_S3` por `radar-fugas-hackathon-cf-2026`.
2. Crea dos roles en **IAM → Roles**:
   - **`radar-finops-lambda-role`** (Trusted entity: `lambda.amazonaws.com`) con `AWSLambdaBasicExecutionRole` + la política inline del paso 1.
   - **`radar-finops-backend-role`** (Trusted entity: `tasks.apprunner.amazonaws.com` o `ecs-tasks.amazonaws.com`) con la política inline del paso 1.

### Paso 3 — AWS Lambda ETL (`lambdas/etl_normalizer`)
1. Empaqueta únicamente `lambdas/etl_normalizer/lambda_function.py` en `etl_normalizer.zip` (no requiere librerías externas: usa `boto3` incluido en el runtime).
2. En **AWS Lambda → Create function**:
   - **Nombre**: `radar-finops-etl-normalizer`
   - **Runtime**: `Python 3.12`
   - **Execution role**: `radar-finops-lambda-role`
   - **Timeout**: `2 min` | **Memory**: `512 MB`
3. Sube `etl_normalizer.zip` y verifica que el **Handler** sea `lambda_function.lambda_handler`.
4. Agrega un **Trigger → S3**:
   - Bucket: `radar-fugas-hackathon-cf-2026`
   - Event type: `All object create events` (`s3:ObjectCreated:*`)
   - Prefix: `raw/`

### Paso 4 — AWS Glue / Amazon Athena
1. Abre **Amazon Athena** en `us-east-2`.
2. En **Settings → Manage**, configura Query result location: `s3://radar-fugas-hackathon-cf-2026/athena-results/`.
3. Ejecuta los 3 bloques de `infra/athena/01_create_tables.sql` (reemplazando `TU_BUCKET_S3` por `radar-fugas-hackathon-cf-2026`):
   - `CREATE DATABASE IF NOT EXISTS cloud_finops_radar_db;`
   - `CREATE EXTERNAL TABLE ... cloud_finops_radar_db.cloud_usage_curated ...`
   - `CREATE OR REPLACE VIEW cloud_finops_radar_db.vw_cloud_finops_efficiency ...`

### Paso 5 — Amazon Bedrock
1. En **Amazon Bedrock → Model access** (región `us-east-2` o `us-east-1`), solicita/habilita acceso a **Anthropic Claude 3.5 Haiku**.
2. Utiliza el **Cross-Region Inference Profile**:
   - `AWS_BEDROCK_MODEL_ID=us.anthropic.claude-3-5-haiku-20241022-v1:0`
   - `AWS_BEDROCK_REGION=us-east-2` (o `us-east-1`).

### Paso 6 — Backend Spring Boot (Amazon ECR + AWS App Runner)
1. Publica la imagen Docker desde `backend/Dockerfile` en **Amazon ECR**:
   ```bash
   aws ecr create-repository --repository-name radar-finops-backend --region us-east-2
   aws ecr get-login-password --region us-east-2 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-2.amazonaws.com
   docker build -t radar-finops-backend:latest ./backend
   docker tag radar-finops-backend:latest <ACCOUNT_ID>.dkr.ecr.us-east-2.amazonaws.com/radar-finops-backend:latest
   docker push <ACCOUNT_ID>.dkr.ecr.us-east-2.amazonaws.com/radar-finops-backend:latest
   ```
2. Crea el servicio en **AWS App Runner → Create service**:
   - **Source**: Container registry → Amazon ECR → `<ACCOUNT_ID>.dkr.ecr.us-east-2.amazonaws.com/radar-finops-backend:latest`
   - **Port**: `8081`
   - **CPU / Memory**: `1 vCPU` / `2 GB` (recomendado para procesar 1M de registros en streaming sin presión de memoria)
   - **Health check**: Protocol `HTTP`, Path `/actuator/health`
   - **Security → Instance role**: `radar-finops-backend-role`
   - **Networking**: si tu RDS está en subredes privadas, adjunta un **VPC Connector** en la misma VPC y abre el puerto `3306` en el Security Group de RDS hacia ese VPC Connector.
3. Configura estas **Variables de entorno** en App Runner (ajusta tus valores reales):
   ```env
   SPRING_PROFILES_ACTIVE=aws
   SERVER_PORT=8081
   DB_HOST=radar-fugas-db.chkusaswm61c.us-east-2.rds.amazonaws.com
   DB_PORT=3306
   DB_NAME=radar-fugas-db
   DB_USERNAME=<TU_USUARIO_RDS>
   DB_PASSWORD=<TU_PASSWORD_RDS>
   AWS_REGION=us-east-2
   AWS_COGNITO_USER_POOL_ID=us-east-2_trFQhGx0Q
   CORS_ALLOWED_ORIGINS=https://<TU-DOMINIO-AMPLIFY-O-CLOUDFRONT>,http://localhost:4200
   AWS_S3_BUCKET=radar-fugas-hackathon-cf-2026
   AWS_RADAR_S3_ENABLED=true
   RADAR_USE_COMPACT_SAMPLE_DATA=true
   AWS_ATHENA_ENABLED=true
   AWS_ATHENA_DATABASE=cloud_finops_radar_db
   AWS_ATHENA_WORKGROUP=primary
   AWS_ATHENA_OUTPUT_LOCATION=s3://radar-fugas-hackathon-cf-2026/athena-results/
   AWS_BEDROCK_ENABLED=true
   AWS_BEDROCK_REGION=us-east-2
   AWS_BEDROCK_MODEL_ID=us.anthropic.claude-3-5-haiku-20241022-v1:0
   AWS_BEDROCK_MAX_TOKENS=1400
   SWAGGER_ENABLED=false
   ```
   > Nota: al usar `Instance role = radar-finops-backend-role`, **no definas** `AWS_ACCESS_KEY_ID` ni `AWS_SECRET_ACCESS_KEY`; el SDK v2 toma credenciales temporales del rol automáticamente.

### Paso 7 — Frontend Angular 19 (AWS Amplify Hosting — Recomendado)
El repositorio ya incluye `amplify.yml` en la raíz apuntando a `frontend/dist/frontend/browser`.

1. En **AWS Amplify → Create new app → Deploy from Git**, conecta tu repositorio y rama principal (Amplify detectará automáticamente `amplify.yml`).
2. Una vez desplegado, ve a **Hosting → Rewrites and redirects** y agrega estas 2 reglas **en este orden exacto**:
   - **Regla 1 (Proxy API sin problemas de CORS)**:
     - Source: `/api/<*>`
     - Target: `https://<TU-URL-APP-RUNNER>/api/<*>`
     - Type: `200 (Rewrite)`
   - **Regla 2 (Fallback SPA Angular)**:
     - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
     - Target: `/index.html`
     - Type: `200 (Rewrite)`
3. Copia la URL HTTPS de Amplify (ej. `https://main.d1234abcd.amplifyapp.com`) y agrégala a `CORS_ALLOWED_ORIGINS` en App Runner y en el CORS de S3.

*(Alternativa: S3 Static Website / OAC + CloudFront con 2 Origins — S3 para `/` y App Runner para el Behavior `/api/*`, más Custom Error Response `403/404 → /index.html` código `200`).*

---

## Checklist de Pruebas en Nube (End-to-End)

### 1. Verificar salud del Backend (App Runner)
```bash
curl -i https://<TU-URL-APP-RUNNER>/actuator/health
# Esperado: HTTP 200 {"status":"UP"}
```

### 2. Verificar protección JWT (debe rechazar sin token en perfil `aws`)
```bash
curl -i https://<TU-URL-APP-RUNNER>/api/radar/status
# Esperado: HTTP 401 Unauthorized
```

### 3. Probar pipeline S3 → Lambda ETL → Athena
1. Sube un archivo de prueba de `sample-data/` (por ejemplo `02_ec2_compute.csv`) a `s3://radar-fugas-hackathon-cf-2026/raw/ec2_compute/02_ec2_compute.csv`:
   ```bash
   aws s3 cp sample-data/02_ec2_compute.csv s3://radar-fugas-hackathon-cf-2026/raw/ec2_compute/02_ec2_compute.csv
   ```
2. Verifica en **CloudWatch Logs** (`/aws/lambda/radar-finops-etl-normalizer`) que devolvió `statusCode: 200` y creó el archivo NDJSON en `s3://radar-fugas-hackathon-cf-2026/curated/ec2_compute/02_ec2_compute.jsonl`.
3. En **Amazon Athena**, ejecuta una consulta de `infra/athena/02_anomaly_queries.sql`:
   ```sql
   SELECT service, environment, COUNT(*) AS filas, ROUND(SUM(estimated_waste_usd), 2) AS fuga_usd
   FROM cloud_finops_radar_db.vw_cloud_finops_efficiency
   GROUP BY service, environment;
   ```

### 4. Probar la App Web completa en el navegador
1. Abre tu URL HTTPS de **AWS Amplify / CloudFront**.
2. **Auth Cognito**:
   - Crea un usuario en `/auth/register` (o inicia sesión con un usuario ya existente en el pool `us-east-2_trFQhGx0Q`), confirma el código por correo si aplica e inicia sesión.
   - Verifica en `/app/profile` que el estado muestre **Cognito JWT**.
3. **Radar FinOps (`/app/radar`)**:
   - Confirma en la barra superior de arquitectura que `Amazon S3`, `Amazon Athena` y `Amazon Bedrock` aparecen conectados/activos.
   - Haz clic en **"Cargar demo (10 fuentes / 1M datos) y detectar fugas"** o sube un CSV real de `sample-data/`.
   - Verifica el **Top 3 Hallazgos Ejecutivos FinOps**, la gráfica **Distribución de Desperdicio por Categoría**, el botón **Copiar AWS CLI** y marca un hallazgo como **Resuelto**.
4. **Presupuesto Cloud (`/app/finance`)**:
   - Confirma el badge **"Sincronizado con Radar FinOps AWS"**, el descuento del ahorro recuperado y la alerta automática si ajustas el tope mensual por debajo del gasto actual.
5. **Color de Acento + Modo Oscuro**:
   - Cambia el color de acento desde el selector de la barra superior (y desde `/app/profile`), alterna el switch Claro/Oscuro y verifica que tarjetas Glassmorphism y gráficas Chart.js actualicen su paleta y persistan al recargar la página.
