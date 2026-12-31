import { useState } from 'react';

interface ImageSource {
  src: string;
  width: number;
  height: number;
}

interface SmartImageProps {
  small: ImageSource;
  large: ImageSource;
  alt: string;
  sizes: string;
  eager?: boolean;
  className?: string;
}

/** A static image over pencil shading. If it is missing, the shading stays and no broken icon shows. */
export function SmartImage({ small, large, alt, sizes, eager = false, className = '' }: SmartImageProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div role="img" aria-label={alt} className={`hatch ${className}`} />;

  const srcSet =
    small.width < large.width ? `${small.src} ${small.width}w, ${large.src} ${large.width}w` : undefined;
  return (
    <img
      src={small.src}
      srcSet={srcSet}
      sizes={sizes}
      width={large.width}
      height={large.height}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      onError={() => setFailed(true)}
      className={`hatch ${className}`}
    />
  );
}
