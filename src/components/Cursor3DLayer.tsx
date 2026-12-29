import { useEffect, useRef } from 'react';

/**
 * Lightweight, GPU-accelerated 3D spatial cursor reticle for desktop fine pointers.
 * Banks smoothly in 3D perspective based on pointer velocity, morphs over buttons/links,
 * and emits a subtle ring pulse on click without blocking clicks or hiding text inputs.
 */
export function Cursor3DLayer() {
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canUseCursor =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canUseCursor) return;

    const ring = ringRef.current;
    const dot = dotRef.current;
    const pulse = pulseRef.current;
    if (!ring || !dot || !pulse) return;

    let tx = window.innerWidth / 2;
    let ty = window.innerHeight / 2;
    let x = tx;
    let y = ty;
    let vx = 0;
    let vy = 0;
    let hovering = false;
    let overInput = false;
    let visible = false;
    let pressing = false;
    let rafId = 0;
    let lastTime = performance.now();

    const updateVisibility = () => {
      const opacity = visible && !overInput ? '1' : '0';
      ring.style.opacity = opacity;
      dot.style.opacity = opacity;
    };

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      visible = true;
      const target = e.target as Element | null;
      overInput = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]'));
      hovering = Boolean(target?.closest('button, a, [role="button"], label'));
      updateVisibility();
    };

    const onLeave = () => {
      visible = false;
      updateVisibility();
    };

    const onDown = (e: PointerEvent) => {
      pressing = true;
      const target = e.target as Element | null;
      if (target?.closest('input, textarea, select')) return;
      pulse.style.transition = 'none';
      pulse.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(0.35)`;
      pulse.style.opacity = '0.75';
      // Trigger reflow so CSS transition restarts cleanly
      void pulse.offsetWidth;
      pulse.style.transition = 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease-out';
      pulse.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) scale(2.2)`;
      pulse.style.opacity = '0';
    };

    const onUp = () => {
      pressing = false;
    };

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const prevX = x;
      const prevY = y;
      const follow = 1 - Math.exp(-15 * dt);
      x += (tx - x) * follow;
      y += (ty - y) * follow;
      vx = (x - prevX) / Math.max(0.008, dt);
      vy = (y - prevY) / Math.max(0.008, dt);

      const tiltY = Math.max(-36, Math.min(36, vx * 0.032));
      const tiltX = Math.max(-36, Math.min(36, -vy * 0.032));
      const scale = pressing ? 0.82 : hovering ? 1.48 : 1;

      dot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%) scale(${pressing ? 1.35 : 1})`;
      ring.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) perspective(240px) rotateX(${tiltX.toFixed(1)}deg) rotateY(${tiltY.toFixed(1)}deg) scale(${scale})`;
      ring.style.borderColor = hovering
        ? 'rgba(52, 211, 153, 0.9)'
        : 'rgba(56, 189, 248, 0.72)';

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90] hidden sm:block overflow-hidden"
      aria-hidden="true"
    >
      {/* Click expanding shockwave ring */}
      <div
        ref={pulseRef}
        className="fixed top-0 left-0 h-8 w-8 rounded-full border border-sky-400/80 opacity-0 will-change-transform"
      />
      {/* 3D velocity-tilting outer gimbal ring */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 h-9 w-9 rounded-full border-[1.5px] border-sky-400/70 bg-sky-400/[0.04] shadow-[0_0_16px_rgba(56,189,248,0.28)] opacity-0 transition-[opacity,border-color] duration-150 will-change-transform"
      />
      {/* Crisp center anchor dot */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)] opacity-0 transition-opacity duration-150 will-change-transform"
      />
    </div>
  );
}
