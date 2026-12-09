# Guía de Publicación y Migración a GitHub — K4 Psychology

Este proyecto está aislado e independiente para trasladarse al repositorio empresarial de **K4 Code Studio** cuando se disponga del alojamiento y nombre comercial definitivo.

## 1. Preparación antes de publicar
1. Verificar que no existan datos clínicos reales ni credenciales en el repositorio (el sistema usa datos ficticios semilla en `src/infrastructure/storage/seedData.ts`).
2. Integrar los recursos gráficos finales de Gemini en `public/brand/` y actualizar sus rutas en `src/config/assets.ts` y `vite.config.ts` (iconos PWA).

## 2. Subir al repositorio empresarial
```bash
git init
git add .
git commit -m "feat: primera version funcional K4 Psychology"
git branch -M main
git remote add origin https://github.com/K4-Code-Studio/k4-psychology.git
git push -u origin main
```

## 3. Consideraciones sobre GitHub Pages
- El archivo `vite.config.ts` ya usa `base: './'` para compatibilidad con subrutas de GitHub Pages.
- **Importante sobre términos de uso:** GitHub Pages es apto para pruebas estáticas de prototipo (sin backend ni datos clínicos reales en el repo), pero **no debe usarse para operación comercial de pago ni SaaS**. Para la etapa comercial o cuando se conecte PostgreSQL, migrar el frontend a Cloudflare Pages, Vercel o servidor propio.
