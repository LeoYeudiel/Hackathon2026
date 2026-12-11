# Backend — Spring Boot 3.4 + Java 21 + JPA + AWS Cognito

Plantilla de servidor backend diseñada para desplegarse como contenedor en AWS (ECS Fargate, App Runner o EC2), conectarse a **Amazon RDS (MySQL)** mediante **Spring Data JPA / Hibernate** y autenticar peticiones usando JWTs de **Amazon Cognito** como OAuth2 Resource Server.

Made by:
Calderon Rivera Mario Alberto
Piña Ramirez Leo Yeudiel


## Stack incluido

- **Java 21 (LTS)** + **Spring Boot 3.4.4** + **Maven**
- **ORM**: Spring Data JPA + Hibernate (`mysql-connector-j` para AWS RDS y `h2` en modo MySQL para desarrollo local/pruebas)
- **Seguridad**: Spring Security 6 + OAuth2 Resource Server (JWT) + mapeo automático del claim `cognito:groups` a roles `ROLE_*`
- **Validación y errores**: Jakarta Validation + respuestas de error en formato RFC-7807 (`ProblemDetail`)
- **Documentación API**: Swagger UI / OpenAPI 3 (`springdoc-openapi-starter-webmvc-ui`) con soporte Bearer JWT
- **Observabilidad**: Spring Boot Actuator (`/actuator/health`) listo para health checks de AWS ALB / ECS / App Runner
- **Contenedorización**: `Dockerfile` multi-stage con usuario no-root

## Estructura de paquetes

```text
backend/
├── Dockerfile
├── pom.xml
├── .env.example
└── src/
    ├── main/
    │   ├── java/com/hackathon/backend/
    │   │   ├── BackendApplication.java
    │   │   ├── config/SecurityConfig.java
    │   │   ├── security/CognitoJwtAuthenticationConverter.java
    │   │   ├── model/{User.java, Role.java}
    │   │   ├── repository/UserRepository.java
    │   │   ├── dto/{UserResponse.java, UpdateUserRequest.java}
    │   │   ├── service/UserService.java
    │   │   ├── controller/{PublicController.java, UserController.java}
    │   │   └── exception/{GlobalExceptionHandler.java, ResourceNotFoundException.java}
    │   └── resources/
    │       ├── application.yml
    │       ├── application-local.yml   # H2 en memoria + consola /h2-console
    │       └── application-aws.yml     # MySQL RDS + Cognito issuer-uri
    └── test/
        ├── java/com/hackathon/backend/...
        └── resources/application-test.yml
```

## Ejecución local

Requisitos: **JDK 21** y **Maven 3.9+** (o Docker).

### 1. Con Maven Wrapper (perfil `local` por defecto usando H2)

Requiere **JDK 21** (`JAVA_HOME` apuntando a Java 21 si tu sistema usa otra versión por defecto).

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

En Linux / macOS:

```bash
cd backend
./mvnw spring-boot:run
```

- Swagger UI: `http://localhost:8081/swagger-ui.html`
- Especificación OpenAPI JSON: `http://localhost:8081/v3/api-docs`
- API pública de prueba: `GET http://localhost:8081/api/public/ping`
- Health check: `GET http://localhost:8081/actuator/health`
- Consola H2 (solo en perfil `local`): `http://localhost:8081/h2-console` (JDBC URL: `jdbc:h2:mem:hackathon_db`, usuario: `sa`, contraseña vacía)

### 2. Ejecutar pruebas automatizadas

```powershell
cd backend
.\mvnw.cmd test
```

Las pruebas utilizan H2 en memoria y tokens JWT simulados con `spring-security-test`, por lo que no requieren conexión a AWS.

### 3. Con Docker

```bash
cd backend
docker build -t hackathon-backend:latest .
docker run -p 8081:8081 --env-file .env.example hackathon-backend:latest
```

## Integración con AWS (perfil `aws`)

Configura las variables de entorno (ver `.env.example`) en tu servicio de AWS (ECS Task Definition, App Runner o Elastic Beanstalk):

| Variable | Descripción |
| :--- | :--- |
| `SPRING_PROFILES_ACTIVE` | Usar `aws` |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | Endpoint, puerto (`3306`) y base de datos de Amazon RDS (MySQL) |
| `DB_USERNAME`, `DB_PASSWORD` | Credenciales de MySQL (recomendado inyectar desde AWS Secrets Manager) |
| `AWS_REGION` | Región de AWS del User Pool (ej. `us-east-1`) |
| `AWS_COGNITO_USER_POOL_ID` | ID del User Pool de Amazon Cognito (ej. `us-east-1_XXXXXXXXX`) |
| `CORS_ALLOWED_ORIGINS` | Orígenes permitidos separados por coma (ej. URL del frontend en CloudFront/Amplify) |

## Endpoints base incluidos

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/public/ping` | Público | Verificación rápida del servicio |
| `GET` | `/actuator/health` | Público | Health check para AWS ALB / ECS / App Runner |
| `GET` | `/api/users/me` | JWT válido | Obtiene o sincroniza en BD al usuario autenticado por su `sub` de Cognito |
| `PUT` | `/api/users/me` | JWT válido | Actualiza el perfil (`fullName`) del usuario autenticado |
| `GET` | `/api/admin/users` | Rol `ADMIN` | Lista usuarios (requiere pertenecer al grupo `ADMIN` en Cognito) |
| `POST` | `/api/storage/upload` | JWT válido | Sube imagen, video o archivo vía `multipart/form-data` a S3 |
| `POST` | `/api/storage/presigned-upload` | JWT válido | Genera URL prefirmada `PUT` para subir archivos grandes directo a S3 |
| `GET` | `/api/storage/files` | JWT válido | Lista objetos del bucket S3 (opcionalmente filtrando por `prefix`) |
| `GET` | `/api/storage/presigned-url` | JWT válido | Genera URL temporal prefirmada `GET` para visualizar o descargar |
| `GET` | `/api/storage/download` | JWT válido | Descarga el binario del archivo desde S3 a través del backend |
| `DELETE` | `/api/storage/files` | JWT válido | Elimina un archivo del bucket S3 por su `key` |

## Almacenamiento con Amazon S3

Configura las variables de entorno en `.env.example` (`AWS_S3_BUCKET`, `AWS_REGION`, `AWS_S3_PRESIGNED_EXPIRATION_MINUTES`, y opcionalmente `AWS_S3_ENDPOINT` / `AWS_S3_PATH_STYLE_ACCESS=true` para LocalStack o MinIO). En producción sobre AWS ECS / App Runner / EC2 usa un **IAM Role** con permisos `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` y `s3:DeleteObject` sobre el bucket.

Si el frontend sube videos o archivos grandes directo mediante URLs prefirmadas (`PUT`), habilita **CORS** en el bucket S3 para el dominio del frontend:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedOrigins": ["http://localhost:4200", "https://tu-dominio-cloudfront"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```
