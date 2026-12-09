import React, { useState } from 'react';
import { BRAND_ASSETS, BrandAssetKey } from '../config/assets';

interface BrandAssetSlotProps {
  assetKey: BrandAssetKey;
  className?: string;
  compact?: boolean;
  style?: React.CSSProperties;
}

/**
 * Renderiza el recurso gráfico oficial (imagen o video) respetando su proporción
 * original (`object-fit` y encuadre sin deformaciones). Si un recurso aún no ha
 * sido cargado en `public/brand/`, muestra el espacio editorial identificado.
 */
export const BrandAssetSlot: React.FC<BrandAssetSlotProps> = ({
  assetKey,
  className = '',
  compact = false,
  style,
}) => {
  const asset = BRAND_ASSETS[assetKey];
  const [mediaError, setMediaError] = useState(false);

  if (asset.src && !mediaError) {
    if (asset.mediaType === 'video') {
      return (
        <video
          src={asset.src}
          poster={asset.posterSrc}
          autoPlay
          loop
          muted
          playsInline
          aria-label={asset.alt}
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
