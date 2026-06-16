# SNIFA Sancionatorios - TypeScript Scraper

**Repositorio:** https://github.com/M4XVergara/snifa-scraper

Este proyecto es un Web Scraper funcional construido en TypeScript para extraer metadata y documentos en formato PDF de la sección de **Procedimientos Sancionatorios** del Sistema Nacional de Información de Fiscalización Ambiental (SNIFA).

Se diseñó siguiendo estrictamente la restricción de **no automatización de navegadores** (sin Puppeteer/Playwright), operando únicamente mediante peticiones HTTP optimizadas y parseo de estructuras HTML.

## Características Principales
- **Evasión de Rate Limiting (429):** Implementa un algoritmo de Backoff Exponencial con Jitter aleatorio para gestionar bloqueos temporales del servidor.
- **Descargas Estructuradas:** Almacena los archivos en una carpeta `downloads/`, aislando cada expediente por su Rol y Región.
- **Manejo de Fallos Imprevistos:** Registra de manera resiliente las descargas fallidas en un archivo JSON final (`fallas.json`) sin detener el hilo de ejecución principal.
- **Paginación Automática:** Solicita iterativamente cada página de resultados de la API de DataTables.
- **Extracción de Metadata:** Captura datos de cada expediente (rol, empresa, región, estado) y detalles de la ficha individual.

## Requisitos Previos
- [Node.js](https://nodejs.org/) v18 o superior.
- npm o yarn.

## Instalación

```bash
git clone https://github.com/M4XVergara/snifa-scraper.git
cd snifa-scraper
npm install
```

## Uso

### Ejecución Completa
Para procesar **todos** los expedientes del sitio SNIFA:

```bash
npm start
```

Este comando compila el TypeScript (`tsc`) y ejecuta el scraper contra toda la base de datos de procedimientos sancionatorios. Puede tardarse varias horas dependiendo del total de expedientes y la tasa de descargas.

### Ejecución con Límites (Demostración)
Para una ejecución rápida de **una página** (primeros 100 expedientes):

```bash
npm start -- --max-pages=1
```

Para procesar exactamente **10 expedientes**:

```bash
npm start -- --max-expedientes=10
```

Combina ambos límites si lo necesitas:

```bash
npm start -- --max-pages=2 --max-expedientes=50
```

## Estructura de Resultados

Después de la ejecución, encontrarás en `downloads/`:

```
downloads/
├── F-021-2026-Región de Magallanes.../
│   ├── metadata.json                  # Metadata del expediente y ficha
│   ├── Formulación de Cargos - Formulación de Cargos - 08-06-2026.pdf
│   ├── memo designa fiscal instructor CES PUNTA PEDRO - Otros - 08-06-2026.pdf
│   └── ... (más PDFs)
├── F-020-2026-Región de Coquimbo.../
│   ├── metadata.json
│   └── ... (PDFs)
└── fallas.json                       # Log de descargas fallidas (si las hay)
```

## Arquitectura

### Componentes Principales

**`src/index.ts`** — Orquestación principal
- Solicita páginas iterativas a `ObtenerResultadosGrid`
- Para cada expediente, obtiene su ficha HTML
- Extrae documentos y los descarga
- Maneja reintentos ante 429

**`src/client.ts`** — Utilidades de red
- `requestWithRetry()`: GET/POST con reintentos automáticos
- Backoff exponencial: `2^attempts * INITIAL_DELAY + jitter`
- Máximo de 5 reintentos por solicitud

**`src/parser.ts`** — Extracción de datos
- `parsearFicha()`: extrae documentos de la tabla `#documentos`
- `parsearFichaMetadata()`: captura título, fechas, unidad fiscalizable

**`src/utils.ts`** — Utilidades auxiliares (si es necesario)

### Flujo de Ejecución

1. **Solicitud inicial**: POST a `ObtenerResultadosGrid` con `draw=1, start=0, length=100`
2. **Extracción de filas**: Parsea el array `data` devuelto por DataTables
3. **Para cada expediente**:
   - GET `/Sancionatorio/Ficha/{ID}`
   - Extrae documentos desde `#documentos table`
   - Descarga cada PDF con reintentos (429 → backoff)
   - Guarda metadata JSON
4. **Siguiente página**: Incrementa `start` y repite hasta completar

## Manejo de Errores

### Estrategia 429 (Too Many Requests)

Cuando el servidor responde con código 429:

1. Espera `2000 * 2^(intento) + jitter(0-1000)` ms
2. Reintenta la solicitud
3. Máximo 5 intentos consecutivos
4. Si fallan los 5 intentos, registra el error en `fallas.json`

### Errores No-Recuperables

Errores como 404, 403 y otros se lanzan inmediatamente sin reintentos.

## Implementación de Detalles

### Parsing de Listado

El endpoint `ObtenerResultadosGrid` devuelve datos en formato DataTables:

```json
{
  "draw": 1,
  "recordsTotal": 3377,
  "recordsFiltered": 3377,
  "data": [
    [
      "1",
      "F-021-2026",
      "<ul>...</ul>",
      "<ul>...</ul>",
      "...",
      "...",
      "En curso",
      "<a href='/Sancionatorio/Ficha/4520'>..."
    ],
    ...
  ]
}
```

Cada fila es un array; normalizamos mediante `normalizarRowData()` para extraer:
- Rol (columna 1)
- Región (columna 5, limpio de HTML)
- ID de ficha (del enlace en columna 7)

### Descarga de PDFs

Cada PDF descargado se nombra así:

```
{NombreDocumento} - {TipoDocumento} - {Fecha}.pdf
```

Ejemplo:
```
Formulación de Cargos - Formulación de Cargos - 08-06-2026.pdf
```

Esto permite identificar rápidamente cada documento al revisar los archivos descargados.

## Limitaciones y Consideraciones

- **Rate Limiting**: SNIFA limita descargas a ~1-2 PDFs/seg. El scraper respeta esto con `delay(1500)` entre operaciones.
- **Disponibilidad**: Algunos expedientes pueden no tener documentos adjuntos; se registran en el log.
- **Tamaño de Datos**: Con 3377 expedientes y múltiples PDFs por expediente, pueden acumularse varios GB de datos.

## Desarrollo

Para trabajar en el proyecto:

```bash
# Compilar TypeScript
npm run build

# Ejecutar scraper compilado directamente
node dist/index.js -- --max-pages=1

# Depuración
npm run build && node --inspect-brk dist/index.js
```

## Troubleshooting

**P: El scraper se detiene después de unos segundos**
R: Probablemente se agotaron los reintentos de 429. Revisa `downloads/fallas.json` para ver qué URLs fallaron. Puedes reejecutar más tarde.

**P: ¿Cuánto tarda procesar todo?**
R: Aproximadamente 6-8 horas para los 3377 expedientes, con delays de seguridad entre solicitudes.

**P: ¿Por qué algunos PDFs no se descargan?**
R: Pueden ser:
  - Cambios de URL (revisar en `fallas.json`)
  - Acceso bloqueado (403, 401)
  - Servidor sobrecargado (429 máximos alcanzados)
  - Documento eliminado (404)

## Licencia

MIT

