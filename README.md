# K4 Psychology — Plataforma de Pedagogía Psicoexpresiva (K4 Code Studio)

Plataforma web y PWA local-first de acompañamiento psicoexpresivo con corriente humanista, registro de expresantes, biblioteca y herramientas expresivas.

## Características principales
- **100% Local (IndexedDB):** Los expedientes, sesiones, anotaciones privadas y documentos PDF/Word se almacenan localmente en el dispositivo del profesional sin enviarse a servidores externos.
- **Arquitectura desacoplada:** Contratos de repositorio (`src/infrastructure/storage/repositories.ts`) y hook de cifrado (`src/infrastructure/storage/cryptoHook.ts`) preparados para futura migración a PostgreSQL y cifrado AES-GCM.
- **PWA Instalable & Offline:** Configurable en escritorio, tablets y teléfonos Android (Google Pixel).
- **Respaldo portátil (`.zip`):** Exportación e importación completa o por paciente incluyendo adjuntos binarios.
- **Identidad visual preparada para Gemini:** Espacios centralizados en `src/config/assets.ts` y `public/brand/`.

## Ejecución local
```bash
npm install
npm run dev
```

## Compilación de producción
```bash
npm run build
npm run preview
```
