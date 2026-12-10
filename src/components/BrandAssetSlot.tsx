import React, { useEffect, useRef, useState } from 'react';
import { BRAND_ASSETS, BrandAssetKey } from '../config/assets';

interface BrandAssetSlotProps {
  assetKey: BrandAssetKey;
  className?: string;
  compact?: boolean;
  style?: React.CSSProperties;
}

/**
 * Renderiza el recurso gráfico oficial (imagen o video) respetando su proporción
 * original (`object-fit` y encuadre sin deformaciones). En móviles fuerza los
 * atributos nativos de reproducción automática silenciosa (`muted`, `playsinline`).
 */
export const BrandAssetSlot: React.FC<BrandAssetSlotProps> = ({
  assetKey,
  className = '',
  compact = false,
  style,
}) => {
  const asset = BRAND_ASSETS[assetKey];
  const [mediaError, setMediaError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    el.defaultMuted = true;
    el.muted = true;
    el.setAttribute('muted', '');
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');

    const tryPlay = () => {
      el.play().catch(() => {});
    };
    tryPlay();

    const onFirstTouch = () => {
      tryPlay();
    };
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    window.addEventListener('pointerdown', onFirstTouch, { once: true, passive: true });

    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('pointerdown', onFirstTouch);
    };
  }, [asset.src]);

  if (asset.src && !mediaError) {
    if (asset.mediaType === 'video') {
      return (
        <video
          ref={videoRef}
          src={asset.src}
          poster={asset.posterSrc}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          aria-label={asset.alt}
          className={`brand-asset-img ${className}`}
          style={{
            objectFit: asset.fit,
            ...style,
          }}
          onCanPlay={() => videoRef.current?.play().catch(() => {})}
          onError={() => setMediaError(true)}
        />
      );
    }

    return (
      <img
        src={asset.src}
        alt={asset.alt}
        className={`brand-asset-img ${className}`}
        style={{
          objectFit: asset.fit,
          ...style,
        }}
        onError={() => setMediaError(true)}
      />
    );
  }

  return (
    <div
      className={`brand-asset-slot ${compact ? 'brand-asset-slot--compact' : ''} ${className}`}
      data-asset-slot={assetKey}
      style={style}
      title={`${asset.label} (${asset.dimensionsHint})`}
    >
      <span className="brand-asset-slot__badge">ESPACIO RESERVADO · {asset.fileName}</span>
      {!compact && (
        <>
          <span className="brand-asset-slot__label">{asset.label}</span>
          <span className="brand-asset-slot__hint">{asset.dimensionsHint}</span>
        </>
      )}
    </div>
  );
};
