# Hackathon AWS — Proyecto Modular

Repositorio monorepo organizado por módulos independientes para desplegar cada componente en su propio servicio de AWS.

## Módulos

| Carpeta | Descripción | Servicios AWS previstos |
| :--- | :--- | :--- |
| `backend/` | Servidor REST en Java 21 + Spring Boot 3.4 con Spring Data JPA (MySQL/H2) y Spring Security OAuth2 Resource Server | ECS Fargate / App Runner, RDS (MySQL), Cognito |
| `frontend/` | Aplicación web en Angular 19 + Tailwind CSS con autenticación (login, registro, recuperar contraseña) y modo claro/oscuro | AWS Amplify / S3 + CloudFront |

> Cada nuevo módulo (por ejemplo `frontend/`, `lambdas/`, `infra/`) se agregará como una carpeta hermana en la raíz del proyecto.
