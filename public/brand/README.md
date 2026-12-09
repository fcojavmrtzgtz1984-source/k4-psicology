# Recursos Visuales — K4 Psychology (Gemini)

Esta carpeta centraliza los recursos gráficos originales generados con Gemini para **K4 Psychology**.
La aplicación está configurada mediante `src/config/assets.ts` para detectar automáticamente estos archivos y mostrar un espacio editorial limpio mientras se incorporan las versiones finales.

## Mapa de archivos esperados

| Slot ID | Archivo esperado | Uso en la aplicación |
| --- | --- | --- |
| `appIcon` | `public/brand/app-icon.png` (o `.svg`) | Icono principal en barra superior y cabecera |
| `symbol` | `public/brand/symbol.svg` | Símbolo gráfico e isotipo minimalista |
| `logoLight` | `public/brand/logo-light.svg` | Logotipo para fondos claros (Crema `#F5F0E8`) |
| `logoDark` | `public/brand/logo-dark.svg` | Logotipo para fondos oscuros (Grafito `#29272D`) |
| `dashboardHero` | `public/brand/dashboard-hero.png` | Ilustración editorial para el Dashboard principal |
| `libraryHeader` | `public/brand/library-header.png` | Recurso visual de cabecera para la Biblioteca Psicológica |
| `toolsHeader` | `public/brand/tools-header.png` | Ilustración de cabecera para Herramientas Terapéuticas |
| `texturePaper` | `public/brand/texture-paper.png` | Textura sutil opcional de papel clínico |
| `pwa192` | `public/brand/pwa-192.png` | Icono PWA 192×192 (actualizar `vite.config.ts` al añadir PNG) |
| `pwa512` | `public/brand/pwa-512.png` | Icono PWA 512×512 (actualizar `vite.config.ts` al añadir PNG) |
| `favicon` | `public/brand/favicon.svg` | Favicon del navegador |

> Al colocar el archivo en `public/brand/` y actualizar su ruta en `src/config/assets.ts`, la interfaz lo renderizará automáticamente sin modificar componentes.
