import { useEffect, useRef, useState, type ReactNode } from 'react';

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
}

/** Clean architectural surface wrapper without distracting neon cursor glow. */
export function SpotlightCard({ children, className = '' }: SpotlightCardProps) {
  return <div className={className}>{children}</div>;
}

interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}

/**
 * Tactile 3D perspective tilt wrapper with a soft cursor-tracking specular glass sheen.
 * Automatically stays flat on touch devices or reduced-motion preferences.
 */
export function TiltCard3D({ children, className = '', maxTilt = 7 }: TiltCard3DProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cardRef.current;
    const glare = glareRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;

    el.style.transform = `perspective(720px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
    if (glare) {
      glare.style.opacity = '1';
      glare.style.background = `radial-gradient(240px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(56,189,248,0.16), transparent 72%)`;
    }
  };

  const handleLeave = () => {
    const el = cardRef.current;
    const glare = glareRef.current;
    if (el) {
      el.style.transform = 'perspective(720px) rotateX(0deg) rotateY(0deg) translateZ(0px)';
    }
    if (glare) {
      glare.style.opacity = '0';
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative transition-transform duration-200 ease-out will-change-transform ${className}`}
    >
      <div
        ref={glareRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 z-10"
      />
      {children}
    </div>
  );
}

interface RevealSectionProps {
  children: ReactNode;
  className?: string;
  id?: string;
}

/** Subtle IntersectionObserver entrance reveal for editorial landing sections. */
export function RevealSection({ children, className = '', id }: RevealSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id={id}
      ref={ref}
      className={`reveal-base ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </section>
  );
}
