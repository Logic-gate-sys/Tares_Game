import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { usePrefersReducedMotion } from "../../animation";

interface SuccessToastProps {
  isVisible: boolean;
  word: string;
  score: number;
}

export const SuccessToast = ({ isVisible, word, score }: SuccessToastProps) => {
  const toastRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!isVisible || !toastRef.current || prefersReducedMotion) return;
    const tween = gsap.fromTo(
      toastRef.current,
      { opacity: 0, y: 14, scale: 0.96, rotate: 2 },
      { opacity: 1, y: 0, scale: 1, rotate: 0, duration: 0.24, ease: "back.out(1.4)", overwrite: "auto" }
    );
    return () => tween.kill();
  }, [isVisible, word, score, prefersReducedMotion]);

  if (!isVisible) return null;

  return (
    <div className="fixed inset-x-0 top-6 z-[100] flex justify-center px-4 pointer-events-none">
      <div
        ref={toastRef}
        role="status"
        aria-live="polite"
        className="max-w-sm border-4 border-deep-ink bg-paper-white neubrutal-shadow px-lg py-md text-center"
      >
        <p className="font-label-mono text-xs uppercase tracking-widest text-secondary">Word accepted</p>
        <h3 className="font-display-lg text-4xl text-primary leading-none my-xs">{word.toUpperCase()}</h3>
        <p className="font-label-bold text-sm bg-sky-blue border-2 border-deep-ink p-sm">+{score} POINTS</p>
      </div>
    </div>
  );
};
