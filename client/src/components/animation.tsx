import { useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";

export const GAME_MOTION = { ease: "power3.out", duration: 0.28, enter: 0.32, stagger: 0.045 } as const;
gsap.defaults({ ease: GAME_MOTION.ease, duration: GAME_MOTION.duration });

type ScatteredLetter = {
  id: number;
  char: string;
  top: string;
  left: string;
  rotate: string;
};

/** Tracks the operating-system motion preference and reacts when it changes. */
export function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = (event: MediaQueryListEvent) =>
      setPrefersReducedMotion(event.matches);

    setPrefersReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  return prefersReducedMotion;
}

/**
 * Decorative keyboard feedback. Every tween is owned by this hook and killed
 * on unmount; reduced-motion users get no floating ghost characters.
 */
export function useAnimation() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const activeTweens = useRef(new Map<gsap.core.Tween, HTMLElement>());

  useEffect(() => () => {
    activeTweens.current.forEach((ghost, tween) => {
      tween.kill();
      ghost.remove();
    });
    activeTweens.current.clear();
  }, []);

  useEffect(() => {
    if (!prefersReducedMotion) return;
    activeTweens.current.forEach((ghost, tween) => {
      tween.kill();
      ghost.remove();
    });
    activeTweens.current.clear();
  }, [prefersReducedMotion]);

  const handleKeyDownAnimation = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (prefersReducedMotion || event.key.length !== 1 || event.key === " ") return;

    const input = event.currentTarget;
    const bounds = input.getBoundingClientRect();
    const ghost = document.createElement("span");
    ghost.textContent = event.key.toUpperCase();
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, {
      position: "fixed",
      left: "0",
      top: "0",
      pointerEvents: "none",
      zIndex: "1000",
      fontFamily: '"Lilita One", sans-serif',
      fontWeight: "800",
      color: "#121721",
      fontSize: "20px",
      textShadow: "2px 2px 0 rgba(18, 23, 33, 0.2)",
      willChange: "transform, opacity",
    });
    document.body.appendChild(ghost);

    const targetX = bounds.left + 16 + input.value.length * 10;
    const targetY = bounds.top + bounds.height / 2 - 10;
    let tween: gsap.core.Tween;
    tween = gsap.fromTo(
      ghost,
      { x: Math.random() * window.innerWidth, y: window.innerHeight + 40, rotate: 18, scale: 1.3, opacity: 0.9 },
      {
        x: targetX,
        y: targetY,
        rotate: 0,
        scale: 1,
        opacity: 0,
        duration: GAME_MOTION.enter,
        ease: GAME_MOTION.ease,
        overwrite: "auto",
        onComplete: () => {
          ghost.remove();
          activeTweens.current.delete(tween);
        },
      }
    );
    activeTweens.current.set(tween, ghost);
  };

  const backgroundLetters = useMemo<ScatteredLetter[]>(() => {
    const pool = ["A", "E", "R", "S", "T", "L", "I", "O"];
    return pool.map((char, id) => ({
      id,
      char,
      top: `${5 + Math.random() * 85}%`,
      left: `${2 + Math.random() * 95}%`,
      rotate: `${Math.random() * 60 - 30}deg`,
    }));
  }, []);

  return { handleKeyDownAnimation, backgroundLetters };
}
