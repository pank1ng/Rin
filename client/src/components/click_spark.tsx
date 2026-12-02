import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
} from 'react';

interface SparkParticle {
  angle: number;
  distanceScale: number;
  lengthScale: number;
  durationScale: number;
}

interface Spark {
  x: number;
  y: number;
  startedAt: number;
  particles: SparkParticle[];
}

export interface ClickSparkProps {
  children: ReactNode;
  sparkColor?: string;
  sparkSize?: number;
  sparkCount?: number;
  distance?: number;
  duration?: number;
  randomness?: number;
  gravity?: number;
  spread?: number;
  direction?: number;
  glow?: number;
  ring?: boolean;
}

export function ClickSpark({
  children,
  sparkColor = 'currentColor',
  sparkSize = 9,
  sparkCount = 8,
  distance = 30,
  duration = 500,
  randomness = 0.2,
  gravity = 0.2,
  spread = 360,
  direction = 0,
  glow = 0,
  ring = false,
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

  const createParticles = useCallback(() => {
    const count = Math.max(1, Math.floor(sparkCount));
    const normalizedSpread = Math.min(360, Math.max(0, spread));
    const normalizedRandomness = Math.min(1, Math.max(0, randomness));
    const fullCircle = normalizedSpread >= 360;
    const angularStep = fullCircle
      ? 360 / count
      : count > 1
        ? normalizedSpread / (count - 1)
        : 0;

    return Array.from({ length: count }, (_, index): SparkParticle => {
      const baseAngle = fullCircle
        ? direction + angularStep * index
        : direction - normalizedSpread / 2 + angularStep * index;
      const angleJitter =
        (Math.random() * 2 - 1) * angularStep * normalizedRandomness * 0.5;
      const randomOffset = (Math.random() * 2 - 1) * normalizedRandomness;

      return {
        angle: ((baseAngle + angleJitter) * Math.PI) / 180,
        distanceScale: Math.max(0.2, 1 + randomOffset * 0.35),
        lengthScale: Math.max(0.25, 1 + randomOffset * 0.5),
        durationScale: Math.max(0.5, 1 + randomOffset * 0.2),
      };
    });
  }, [direction, randomness, sparkCount, spread]);

  const draw = useCallback(
    (timestamp: number) => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext('2d');
      if (!canvas || !context) return;

      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const color = getComputedStyle(canvas).color;

      const safeDuration = Math.max(1, duration);
      const normalizedRandomness = Math.min(1, Math.max(0, randomness));
      const maximumDuration = safeDuration * (1 + normalizedRandomness * 0.2);
      sparksRef.current = sparksRef.current.filter(
        (spark) => timestamp - spark.startedAt < maximumDuration,
      );

      for (const spark of sparksRef.current) {
        context.strokeStyle = color;
        context.lineWidth = 2;
        context.lineCap = 'round';
        context.shadowColor = color;
        context.shadowBlur = Math.max(0, glow);

        for (const particle of spark.particles) {
          const particleDuration = safeDuration * particle.durationScale;
          const progress = Math.min(
            (timestamp - spark.startedAt) / particleDuration,
            1,
          );
          if (progress >= 1) continue;

          const eased = 1 - Math.pow(1 - progress, 3);
          const travelled = Math.max(0, distance) * particle.distanceScale * eased;
          const lineLength = sparkSize * particle.lengthScale * (1 - progress);
          const startDistance = Math.max(0, travelled - lineLength);
          const gravityOffset =
            Math.max(0, distance) * gravity * progress * progress;

          context.globalAlpha = 1 - progress;

          context.beginPath();
          context.moveTo(
            spark.x + Math.cos(particle.angle) * startDistance,
            spark.y + Math.sin(particle.angle) * startDistance + gravityOffset,
          );
          context.lineTo(
            spark.x + Math.cos(particle.angle) * travelled,
            spark.y + Math.sin(particle.angle) * travelled + gravityOffset,
          );
          context.stroke();
        }

        if (ring) {
          const ringProgress = Math.min(
            (timestamp - spark.startedAt) / safeDuration,
            1,
          );
          if (ringProgress < 1) {
            const ringEased = 1 - Math.pow(1 - ringProgress, 3);
            context.globalAlpha = (1 - ringProgress) * 0.65;
            context.lineWidth = 1.5;
            context.beginPath();
            context.arc(
              spark.x,
              spark.y,
              Math.max(0, distance) * ringEased,
              0,
              Math.PI * 2,
            );
            context.stroke();
          }
        }
      }

      context.globalAlpha = 1;
      context.shadowBlur = 0;
      if (sparksRef.current.length > 0) {
        frameRef.current = requestAnimationFrame(draw);
      } else {
        frameRef.current = null;
      }
    },
    [distance, duration, glow, gravity, randomness, ring, sparkSize],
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
        particles: createParticles(),
      });

      if (frameRef.current === null) {
        frameRef.current = requestAnimationFrame(draw);
      }
    },
    [createParticles, draw],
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
