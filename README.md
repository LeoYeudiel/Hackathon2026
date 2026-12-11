# Radar de Fugas Silenciosas — Hackathon AWS 2026

Plataforma de **Inteligencia de Datos Operativos** que cruza automáticamente múltiples fuentes (facturas en CSV, registros de inventario y telemetría energética/logística en JSON) para exponer anomalías ocultas, desperdicio operativo y los **3 hallazgos ejecutivos más críticos** con causa raíz y gráficas limpias.

## Módulos del repositorio

| Carpeta | Descripción | Servicios AWS previstos |
| :--- | :--- | :--- |
| `backend/` | API REST en Java 21 + Spring Boot 3.4: ingesta multi-fuente, motor de correlación, clientes SDK v2 para S3, Athena y Bedrock, y seguridad OAuth2 JWT | ECS Fargate / App Runner, S3, Athena, Bedrock, Cognito, RDS |
| `frontend/` | Aplicación web en Angular 19 + Tailwind CSS + Chart.js con interfaz Glass UI, carga de las 3 fuentes, Top 3 de hallazgos ejecutivos y gráficas comparativas | AWS Amplify / S3 + CloudFront |
| `lambdas/etl_normalizer/` | Función AWS Lambda (Python) disparada por S3 (`raw/`) que limpia, normaliza y escribe NDJSON en `curated/` para Glue/Athena | AWS Lambda + Amazon S3 |
| `infra/` | Scripts DDL y consultas analíticas para Amazon Athena (`infra/athena/`) y política mínima IAM (`infra/iam/radar-iam-policy.json`) | AWS Glue Data Catalog, Amazon Athena, IAM |
| `sample-data/` | Datasets de ejemplo listos para subir o probar (`facturas_operativas.csv`, `inventario_insumos.json`, `energia_logistica.json`) | Amazon S3 |

## Ejecución rápida en local (sin AWS requerido)

### 1. Backend (puerto `8081`)
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

### 2. Frontend (puerto `4200`)
```powershell
cd frontend
npm install
npm start
```

Inicia sesión con cualquier correo/contraseña válida (ej. `demo@radar.aws` / `123456`) y haz clic en **"Cargar demo (3 fuentes) y detectar fugas"** o sube los archivos de `sample-data/`.
