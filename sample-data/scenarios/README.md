# Escenarios de Prueba Multi-Perfil FinOps (4 Entidades × 3 Casos)

Cada carpeta contiene únicamente los CSVs de los servicios contemplados por esa entidad más un archivo `config-budget.json` con la configuración exacta de **Presupuesto y Servicios** para ingresar en `/app/onboarding`.

## Resumen de Perfiles y Budgets Recomendados

| Entidad | Caso | Budget Mensual | Umbrales | Servicios | Gasto CSV Total | Uso Budget | Estado Esperado | Desperdicio Esperado |
|---|---|---:|---:|---:|---:|---:|---|---|
| `empresa-grande` | `01-critico` | $180,000 USD | 80% / 100% | 10 | $302,901.1 USD | 168.28% | Crítico (>= 100%) | 45% - 65% |
| `empresa-grande` | `02-usual` | $180,000 USD | 80% / 100% | 10 | $162,498.7 USD | 90.28% | Warning (>= 80%) | 15% - 28% |
| `empresa-grande` | `03-saludable` | $180,000 USD | 80% / 100% | 10 | $121,016.1 USD | 67.23% | Óptimo (< 75%) | 0% |
| `empresa-mediana` | `01-critico` | $42,000 USD | 80% / 100% | 7 | $71,089.27 USD | 169.26% | Crítico (>= 100%) | 45% - 65% |
| `empresa-mediana` | `02-usual` | $42,000 USD | 80% / 100% | 7 | $38,018.61 USD | 90.52% | Warning (>= 80%) | 15% - 28% |
| `empresa-mediana` | `03-saludable` | $42,000 USD | 80% / 100% | 7 | $28,504 USD | 67.87% | Óptimo (< 75%) | 0% |
| `empresa-chica` | `01-critico` | $8,500 USD | 80% / 100% | 5 | $14,341.75 USD | 168.73% | Crítico (>= 100%) | 45% - 65% |
| `empresa-chica` | `02-usual` | $8,500 USD | 80% / 100% | 5 | $7,613.9 USD | 89.58% | Warning (>= 80%) | 15% - 28% |
| `empresa-chica` | `03-saludable` | $8,500 USD | 80% / 100% | 5 | $5,750.9 USD | 67.66% | Óptimo (< 75%) | 0% |
| `freelancer` | `01-critico` | $650 USD | 75% / 95% | 4 | $1,100.1 USD | 169.25% | Crítico (>= 100%) | 45% - 65% |
| `freelancer` | `02-usual` | $650 USD | 75% / 95% | 4 | $556.71 USD | 85.65% | Warning (>= 80%) | 15% - 28% |
| `freelancer` | `03-saludable` | $650 USD | 75% / 95% | 4 | $419.88 USD | 64.6% | Óptimo (< 75%) | 0% |

## Cómo Probar en la Aplicación
1. Inicia sesión y entra a `/app/onboarding` (o **Configurar budget y servicios**).
2. Captura el **Budget Mensual**, **Centro de Costos**, **Umbrales** y marca exactamente los **Servicios AWS** indicados en `config-budget.json`.
3. Ve al **Radar de Fugas** (`/app/radar`) y sube los CSVs de la carpeta correspondiente (`01-critico`, `02-usual` o `03-saludable`).
4. Haz clic en **Ejecutar análisis** y compara el diagnóstico en Radar y en **Presupuesto Cloud** (`/app/finance`).
