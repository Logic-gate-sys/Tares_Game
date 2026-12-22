let audioContext: AudioContext | null = null;

type ArcadeSound = "toggle" | "success";

const notes: Record<ArcadeSound, number[]> = {
  toggle: [660],
  success: [660, 880, 1100],
};

/** Plays a short synthesized cue; callers must opt in through a user gesture. */
export function playArcadeSound(kind: ArcadeSound) {
  if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return;

  audioContext ??= new window.AudioContext();
  const context = audioContext;
  if (context.state === "suspended") void context.resume();

  notes[kind].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startAt = context.currentTime + index * 0.075;

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.12, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.13);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.14);
  });
}
