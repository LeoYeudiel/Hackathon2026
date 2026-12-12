# Radar FinOps de Fugas en Nube AWS — Hackathon AWS 2026

Plataforma de **Inteligencia FinOps Cloud** que procesa por carga manual o lote hasta **10 fuentes de servicios AWS** (**AWS Billing CUR, EC2, RDS, EBS, S3, NAT Gateway, ELB/EIP, Lambda, CloudWatch Logs y Amazon Bedrock**) con soporte para **1,000,000 de registros** en streaming, detectando anomalías estadísticas, desperdicio operativo y generando el **Top 3 de hallazgos ejecutivos** con causa raíz y remediación.

## Módulos del repositorio

| Carpeta | Descripción | Servicios AWS previstos |
| :--- | :--- | :--- |
| `backend/` | API REST en Java 21 + Spring Boot 3.4: motor FinOps en streaming (1M+ registros), clientes SDK v2 para S3, Athena y Bedrock, seguridad OAuth2 JWT | ECS Fargate / App Runner, S3, Athena, Bedrock, Cognito, RDS |
| `frontend/` | Aplicación web en Angular 19 + Tailwind CSS + Chart.js (Glass UI), carga manual de 10 fuentes AWS, Top 3 hallazgos FinOps y gráficas comparativas | AWS Amplify / S3 + CloudFront |
| `lambdas/etl_normalizer/` | Función AWS Lambda (Python) disparada por S3 (`raw/`) que normaliza las 10 fuentes al esquema FOCUS en `curated/` | AWS Lambda + Amazon S3 |
| `infra/` | Scripts DDL y consultas analíticas FinOps para Amazon Athena (`infra/athena/`) y política mínima IAM (`infra/iam/radar-iam-policy.json`) | AWS Glue Data Catalog, Amazon Athena, IAM |
| `sample-data/` | Generador (`generate_cloud_datasets.mjs`) y 10 datasets CSV con **1,000,000 de filas** (100,000 por fuente) listos para demostración | Amazon S3 |

## Ejecución rápida en local (sin AWS requerido)

### 1. Backend (puerto `8081`)
```powershell
cd backend
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
.\mvnw.cmd spring-boot:run
```

### 2. Frontend (puerto `4200`)
```powershell
cd frontend
npm.cmd install
npm.cmd start
```

Inicia sesión con cualquier correo/contraseña válida (ej. `demo@finops.aws` / `123456`), ve a **Radar de Fugas** y haz clic en **"Cargar demo (10 fuentes / 1M datos) y detectar fugas"** o sube manualmente cualquiera de los CSV en `sample-data/`.
