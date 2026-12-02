import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
} from 'react';

interface Spark {
  x: number;
  y: number;
  startedAt: number;
}

interface ClickSparkProps {
  children: ReactNode;
  sparkColor?: string;
  sparkSize?: number;
  sparkRadius?: number;
  sparkCount?: number;
  duration?: number;
}

export function ClickSpark({
  children,
  sparkColor = 'currentColor',
  sparkSize = 9,
  sparkRadius = 18,
  sparkCount = 8,
  duration = 420,
}: ClickSparkProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparksRef = useRef<Spark[]>([]);
  const frameRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => {
      reducedMotionRef.current = mediaQuery.matches;
    };

    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const context = canvas.getContext('2d');
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }, []);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  const draw = useCallback(
    (timestamp: number) => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext('2d');
      if (!canvas || !context) return;

      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const color = getComputedStyle(canvas).color;

      sparksRef.current = sparksRef.current.filter(
        (spark) => timestamp - spark.startedAt < duration,
      );

      for (const spark of sparksRef.current) {
        const progress = Math.min((timestamp - spark.startedAt) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const distance = sparkRadius * eased;
        const lineLength = sparkSize * (1 - progress);

        context.strokeStyle = color;
        context.lineWidth = 2;
        context.lineCap = 'round';
        context.globalAlpha = 1 - progress;

        for (let index = 0; index < sparkCount; index += 1) {
          const angle = (Math.PI * 2 * index) / sparkCount;
          const startDistance = Math.max(0, distance - lineLength);

          context.beginPath();
          context.moveTo(
            spark.x + Math.cos(angle) * startDistance,
            spark.y + Math.sin(angle) * startDistance,
          );
          context.lineTo(
            spark.x + Math.cos(angle) * distance,
            spark.y + Math.sin(angle) * distance,
          );
          context.stroke();
        }
      }

      context.globalAlpha = 1;
      if (sparksRef.current.length > 0) {
        frameRef.current = requestAnimationFrame(draw);
      } else {
        frameRef.current = null;
      }
    },
    [duration, sparkCount, sparkRadius, sparkSize],
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    },
    [],
  );

  const handleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (
        reducedMotionRef.current ||
        event.button !== 0 ||
        event.detail === 0
      ) {
        return;
      }

      sparksRef.current.push({
        x: event.clientX,
        y: event.clientY,
        startedAt: performance.now(),
      });

      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(draw);
      }
    },
    [draw],
  );

  const colorStyle = { color: sparkColor } as CSSProperties;

  return (
    <div className="click-spark-root" onClick={handleClick}>
      {children}
      <canvas
        ref={canvasRef}
        className="click-spark-canvas"
        style={colorStyle}
        aria-hidden="true"
      />
    </div>
  );
}

