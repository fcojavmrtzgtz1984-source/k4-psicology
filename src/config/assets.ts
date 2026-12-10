export type BrandAssetKey =
  | 'brandIsotipoPrincipal'
  | 'brandLogotipoHorizontal'
  | 'brandLogotipoVertical'
  | 'appIconPrincipal'
  | 'brandSimboloSecundario'
  | 'dashboardHeroBanner'
  | 'atlasIlustracionPrincipal'
  | 'therapyHerramientasIlustracion';

export interface BrandAssetConfig {
  key: BrandAssetKey;
  fileName: string;
  label: string;
  src: string | null;
  posterSrc?: string;
  mediaType?: 'image' | 'video';
  alt: string;
  fit: 'contain' | 'cover';
  hasEmbeddedText: boolean;
  dimensionsHint: string;
}

/**
 * Registro centralizado de los 8 recursos gráficos oficiales de K4 Psychology.
 * Permite actualizar o sustituir cualquier recurso en un único punto.
 */
export const BRAND_ASSETS: Record<BrandAssetKey, BrandAssetConfig> = {
  brandIsotipoPrincipal: {
    key: 'brandIsotipoPrincipal',
    fileName: 'brand-isotipo-principal',
    label: 'Isotipo Principal 3D',
    src: './brand/brand-isotipo-principal.png',
    alt: 'Isotipo K4 Psychology',
    fit: 'contain',
    hasEmbeddedText: false,
    dimensionsHint: '1024×1024 PNG transparente',
  },
  brandLogotipoHorizontal: {
    key: 'brandLogotipoHorizontal',
    fileName: 'brand-logotipo-horizontal',
    label: 'Logotipo Horizontal',
    src: './brand/brand-logotipo-horizontal.png',
    alt: 'K4 Psychology — Clinical & Research Platform',
    fit: 'contain',
    hasEmbeddedText: true,
    dimensionsHint: '1024×576 PNG transparente',
  },
  brandLogotipoVertical: {
    key: 'brandLogotipoVertical',
    fileName: 'brand-logotipo-vertical',
    label: 'Logotipo Vertical',
    src: './brand/brand-logotipo-vertical.png',
    alt: 'K4 Psychology — Clinical & Research Platform',
    fit: 'contain',
    hasEmbeddedText: true,
    dimensionsHint: '1024×1024 PNG transparente',
  },
  appIconPrincipal: {
    key: 'appIconPrincipal',
    fileName: 'app-icon-principal',
    label: 'Icono Principal de Aplicación y PWA',
    src: './brand/app-icon-principal.jpg',
    alt: 'Icono oficial K4 Psychology',
    fit: 'contain',
    hasEmbeddedText: false,
    dimensionsHint: '1024×1024 (variantes PWA 192/512 PNG)',
  },
  brandSimboloSecundario: {
    key: 'brandSimboloSecundario',
    fileName: 'brand-simbolo-secundario',
    label: 'Símbolo Secundario de Identidad',
    src: './brand/brand-simbolo-secundario.png',
    alt: 'Símbolo secundario K4',
    fit: 'contain',
    hasEmbeddedText: false,
    dimensionsHint: '1024×1024 PNG transparente',
  },
  dashboardHeroBanner: {
    key: 'dashboardHeroBanner',
    fileName: 'dashboard-hero-banner',
    label: 'Encabezado del Dashboard (Video)',
    src: './brand/dashboard-hero-banner.mp4',
    posterSrc: './brand/dashboard-hero-banner.jpg',
    mediaType: 'video',
    alt: 'Composición visual animada K4 Psychology',
    fit: 'cover',
    hasEmbeddedText: false,
    dimensionsHint: 'MP4 loop + poster JPG crema cálido',
  },
  atlasIlustracionPrincipal: {
    key: 'atlasIlustracionPrincipal',
    fileName: 'atlas-ilustracion-principal',
    label: 'Portada de la Biblioteca Psicoexpresiva (Video)',
    src: './brand/atlas-ilustracion-principal.mp4',
    mediaType: 'video',
    alt: 'Portada animada Biblioteca K4 Psychology',
    fit: 'cover',
    hasEmbeddedText: false,
    dimensionsHint: 'MP4 loop editorial',
  },
  therapyHerramientasIlustracion: {
    key: 'therapyHerramientasIlustracion',
    fileName: 'therapy-herramientas-ilustracion',
    label: 'Portada de Herramientas de Acompañamiento (Video)',
    src: './brand/therapy-herramientas-ilustracion.mp4',
    mediaType: 'video',
    alt: 'Portada animada Herramientas de Acompañamiento K4',
    fit: 'cover',
    hasEmbeddedText: false,
    dimensionsHint: 'MP4 loop editorial',
  },
};
