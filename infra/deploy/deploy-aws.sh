#!/usr/bin/env bash
# =============================================================================
# Script de despliegue modular en AWS — Radar FinOps de Fugas en Nube AWS
# Pensado para ejecutarse en AWS CloudShell (o cualquier entorno con aws + docker)
#
# Uso:
#   export AWS_REGION="us-east-2"
#   export S3_BUCKET="radar-fugas-hackathon-cf-2026"
#   export ECR_REPO="radar-finops-backend"
#   export LAMBDA_NAME="radar-finops-etl-normalizer"
#   bash infra/deploy/deploy-aws.sh all
#
# Subcomandos individuales: s3 | iam | lambda | athena | backend | frontend | all
# =============================================================================
set -euo pipefail

STEP="${1:-all}"
AWS_REGION="${AWS_REGION:-us-east-2}"
S3_BUCKET="${S3_BUCKET:-radar-fugas-hackathon-cf-2026}"
FRONTEND_BUCKET="${FRONTEND_BUCKET:-${S3_BUCKET}-web}"
ECR_REPO="${ECR_REPO:-radar-finops-backend}"
LAMBDA_NAME="${LAMBDA_NAME:-radar-finops-etl-normalizer}"
ATHENA_DB="${ATHENA_DB:-cloud_finops_radar_db}"
ATHENA_OUTPUT="${ATHENA_OUTPUT:-s3://${S3_BUCKET}/athena-results/}"
LAMBDA_ROLE_NAME="${LAMBDA_ROLE_NAME:-radar-finops-lambda-role}"
BACKEND_ROLE_NAME="${BACKEND_ROLE_NAME:-radar-finops-backend-role}"

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
echo "==> Cuenta AWS: ${ACCOUNT_ID} | Región: ${AWS_REGION} | Bucket: ${S3_BUCKET}"

deploy_s3() {
  echo "==> [1/6] Configurando Amazon S3 (${S3_BUCKET})..."
  if ! aws s3api head-bucket --bucket "${S3_BUCKET}" 2>/dev/null; then
    aws s3api create-bucket \
      --bucket "${S3_BUCKET}" \
      --region "${AWS_REGION}" \
      --create-bucket-configuration LocationConstraint="${AWS_REGION}"
  fi

  # Prefijos del Data Lake FinOps
  aws s3api put-object --bucket "${S3_BUCKET}" --key "raw/" >/dev/null
  aws s3api put-object --bucket "${S3_BUCKET}" --key "curated/" >/dev/null
  aws s3api put-object --bucket "${S3_BUCKET}" --key "athena-results/" >/dev/null

  # CORS para subidas/descargas con URLs prefirmadas desde el frontend
  cat > /tmp/s3-cors.json <<'EOF'
{
  "CORSRules": [
    {
      "AllowedHeaders": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
      "AllowedOrigins": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}
EOF
  aws s3api put-bucket-cors --bucket "${S3_BUCKET}" --cors-configuration file:///tmp/s3-cors.json
  echo "    S3 listo."
}

deploy_iam() {
  echo "==> [2/6] Configurando roles y política mínima IAM..."
  sed "s/TU_BUCKET_S3/${S3_BUCKET}/g" infra/iam/radar-iam-policy.json > /tmp/radar-iam-policy-resolved.json

  # Rol para AWS Lambda ETL
  cat > /tmp/lambda-trust.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "lambda.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF
  aws iam create-role \
    --role-name "${LAMBDA_ROLE_NAME}" \
    --assume-role-policy-document file:///tmp/lambda-trust.json >/dev/null 2>&1 || true

  aws iam attach-role-policy \
    --role-name "${LAMBDA_ROLE_NAME}" \
    --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole >/dev/null 2>&1 || true

  aws iam put-role-policy \
    --role-name "${LAMBDA_ROLE_NAME}" \
    --policy-name radar-finops-data-access \
    --policy-document file:///tmp/radar-iam-policy-resolved.json

  # Rol para Backend en AWS App Runner / ECS
  cat > /tmp/apprunner-trust.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": ["tasks.apprunner.amazonaws.com", "ecs-tasks.amazonaws.com"] },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF
  aws iam create-role \
    --role-name "${BACKEND_ROLE_NAME}" \
    --assume-role-policy-document file:///tmp/apprunner-trust.json >/dev/null 2>&1 || true

  aws iam put-role-policy \
    --role-name "${BACKEND_ROLE_NAME}" \
    --policy-name radar-finops-backend-access \
    --policy-document file:///tmp/radar-iam-policy-resolved.json

  echo "    Roles IAM listos: ${LAMBDA_ROLE_NAME} y ${BACKEND_ROLE_NAME}."
}

deploy_lambda() {
  echo "==> [3/6] Empaquetando y desplegando AWS Lambda (${LAMBDA_NAME})..."
  LAMBDA_ROLE_ARN="arn:aws:iam::${ACCOUNT_ID}:role/${LAMBDA_ROLE_NAME}"
  (cd lambdas/etl_normalizer && zip -q -r /tmp/etl_normalizer.zip lambda_function.py)

  if aws lambda get-function --function-name "${LAMBDA_NAME}" --region "${AWS_REGION}" >/dev/null 2>&1; then
    aws lambda update-function-code \
      --function-name "${LAMBDA_NAME}" \
      --zip-file fileb:///tmp/etl_normalizer.zip \
      --region "${AWS_REGION}" >/dev/null
  else
    sleep 8
    aws lambda create-function \
      --function-name "${LAMBDA_NAME}" \
      --runtime python3.12 \
      --handler lambda_function.lambda_handler \
      --role "${LAMBDA_ROLE_ARN}" \
      --zip-file fileb:///tmp/etl_normalizer.zip \
      --timeout 120 \
      --memory-size 512 \
      --region "${AWS_REGION}" >/dev/null
  fi

  LAMBDA_ARN="$(aws lambda get-function --function-name "${LAMBDA_NAME}" --region "${AWS_REGION}" --query 'Configuration.FunctionArn' --output text)"

  aws lambda add-permission \
    --function-name "${LAMBDA_NAME}" \
    --statement-id "s3-raw-trigger-${S3_BUCKET}" \
    --action "lambda:InvokeFunction" \
    --principal s3.amazonaws.com \
    --source-arn "arn:aws:s3:::${S3_BUCKET}" \
    --region "${AWS_REGION}" >/dev/null 2>&1 || true

  cat > /tmp/s3-notification.json <<EOF
{
  "LambdaFunctionConfigurations": [
    {
      "Id": "RadarFinOpsRawToCurated",
      "LambdaFunctionArn": "${LAMBDA_ARN}",
      "Events": ["s3:ObjectCreated:*"],
      "Filter": {
        "Key": {
          "FilterRules": [
            { "Name": "prefix", "Value": "raw/" }
          ]
        }
      }
    }
  ]
}
EOF
  aws s3api put-bucket-notification-configuration \
    --bucket "${S3_BUCKET}" \
    --notification-configuration file:///tmp/s3-notification.json

  echo "    Lambda y trigger S3 (raw/ -> curated/) configurados."
}

deploy_athena() {
  echo "==> [4/6] Creando base de datos, tabla externa y vista en Amazon Athena..."
  run_athena_sql() {
    local sql="$1"
    local qid
    qid="$(aws athena start-query-execution \
      --region "${AWS_REGION}" \
      --query-string "${sql}" \
      --result-configuration "OutputLocation=${ATHENA_OUTPUT}" \
      --query 'QueryExecutionId' --output text)"
    echo "    QueryExecutionId: ${qid}"
    sleep 3
  }

  run_athena_sql "CREATE DATABASE IF NOT EXISTS ${ATHENA_DB};"

  TABLE_SQL="$(awk '/CREATE EXTERNAL TABLE/,/LOCATION/' infra/athena/01_create_tables.sql | sed "s/TU_BUCKET_S3/${S3_BUCKET}/g")"
  run_athena_sql "${TABLE_SQL}"

  VIEW_SQL="$(awk '/CREATE OR REPLACE VIEW/,0' infra/athena/01_create_tables.sql)"
  run_athena_sql "${VIEW_SQL}"
  echo "    Athena DDL enviado (${ATHENA_DB}.vw_cloud_finops_efficiency)."
}

deploy_backend() {
  echo "==> [5/6] Construyendo imagen Docker y subiendo a Amazon ECR (${ECR_REPO})..."
  ECR_URI="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}"

  aws ecr create-repository --repository-name "${ECR_REPO}" --region "${AWS_REGION}" >/dev/null 2>&1 || true
  aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

  docker build -t "${ECR_REPO}:latest" ./backend
  docker tag "${ECR_REPO}:latest" "${ECR_URI}:latest"
  docker push "${ECR_URI}:latest"

  echo "    Imagen publicada en: ${ECR_URI}:latest"
  echo "    Siguiente paso: crea o actualiza tu servicio en AWS App Runner apuntando a ${ECR_URI}:latest (puerto 8081)."
}

deploy_frontend() {
  echo "==> [6/6] Compilando Angular y publicando en S3 (${FRONTEND_BUCKET})..."
  (cd frontend && npm ci && npm run build)

  if ! aws s3api head-bucket --bucket "${FRONTEND_BUCKET}" 2>/dev/null; then
    aws s3api create-bucket \
      --bucket "${FRONTEND_BUCKET}" \
      --region "${AWS_REGION}" \
      --create-bucket-configuration LocationConstraint="${AWS_REGION}"
  fi

  aws s3 sync frontend/dist/frontend/browser "s3://${FRONTEND_BUCKET}" --delete
  echo "    Frontend subido a s3://${FRONTEND_BUCKET}. Conéctalo a CloudFront (o usa AWS Amplify Hosting con amplify.yml)."
}

case "${STEP}" in
  s3)       deploy_s3 ;;
  iam)      deploy_iam ;;
  lambda)   deploy_lambda ;;
  athena)   deploy_athena ;;
  backend)  deploy_backend ;;
  frontend) deploy_frontend ;;
  all)
    deploy_s3
    deploy_iam
    deploy_lambda
    deploy_athena
    deploy_backend
    deploy_frontend
    ;;
  *)
    echo "Uso: $0 [s3|iam|lambda|athena|backend|frontend|all]"
    exit 1
    ;;
esac
