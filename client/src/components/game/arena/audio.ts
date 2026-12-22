let audioContext: AudioContext | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicScene: ArcadeMusicScene | null = null;
let musicStep = 0;
let audioEnabled = false;

export type ArcadeMusicScene = "waiting" | "countdown" | "playing" | "low-time" | "paused" | "round-over" | "results";
type ArcadeSound = "toggle" | "success" | "countdown" | "round-start" | "pause" | "round-end" | "victory" | "finish";

const soundNotes: Record<ArcadeSound, number[]> = {
  toggle: [660],
  success: [660, 880, 1100],
  countdown: [523, 659, 784],
  "round-start": [523, 659, 784, 1047],
  pause: [587, 440],
  "round-end": [784, 659, 523],
  victory: [523, 659, 784, 1047, 1319],
  finish: [659, 523, 392],
};

const soundDurations: Partial<Record<ArcadeSound, number>> = {
  success: 0.105,
  countdown: 0.12,
  "round-start": 0.15,
  victory: 0.2,
};

const musicPatterns: Record<ArcadeMusicScene, { notes: number[]; tempo: number; wave: OscillatorType }> = {
  waiting: { notes: [392, 523, 659, 523, 440, 523, 587, 523], tempo: 760, wave: "sine" },
  countdown: { notes: [523, 659, 784, 988], tempo: 360, wave: "triangle" },
  playing: { notes: [392, 494, 587, 494, 440, 523, 659, 523], tempo: 520, wave: "triangle" },
  "low-time": { notes: [440, 440, 523, 440, 587, 523], tempo: 300, wave: "square" },
  paused: { notes: [330, 392, 440, 392], tempo: 900, wave: "sine" },
  "round-over": { notes: [659, 784, 659, 523], tempo: 620, wave: "sine" },
  results: { notes: [523, 659, 784, 1047, 784, 1047], tempo: 680, wave: "triangle" },
};

function getAudioContext() {
  if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
  audioContext ??= new window.AudioContext();
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

function playTone(frequency: number, duration: number, wave: OscillatorType, volume: number, delay = 0) {
  const context = getAudioContext();
  if (!context || !audioEnabled) return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const startAt = context.currentTime + delay;
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

/** Short, original UI cues. Audio is only emitted after the player opts in. */
export function playArcadeSound(kind: ArcadeSound) {
  if (!audioEnabled) return;
  const duration = soundDurations[kind] ?? 0.14;
  const wave: OscillatorType = kind === "countdown" ? "sine" : "triangle";
  soundNotes[kind].forEach((frequency, index) => {
    playTone(frequency, duration, wave, kind === "success" ? 0.085 : 0.07, index * (duration * 0.72));
  });
}

/** Starts or changes the quiet, original scene loop without restarting on timer ticks. */
export function setArcadeMusicScene(scene: ArcadeMusicScene) {
  if (!audioEnabled || musicScene === scene) return;
  const context = getAudioContext();
  if (!context) return;

  if (musicTimer !== null) clearInterval(musicTimer);
  musicTimer = null;
  musicScene = scene;
  musicStep = 0;
  const pattern = musicPatterns[scene];

  const scheduleNextNote = () => {
    const note = pattern.notes[musicStep % pattern.notes.length];
    const bass = pattern.notes[(musicStep + 4) % pattern.notes.length] / 2;
    playTone(note, 0.24, pattern.wave, 0.018);
    if (musicStep % 2 === 0) playTone(bass, 0.38, "sine", 0.012);
    musicStep += 1;
  };

  scheduleNextNote();
  musicTimer = setInterval(scheduleNextNote, pattern.tempo);
}

/** Must be called from a user gesture to unlock browser audio playback. */
export function enableArcadeAudio() {
  audioEnabled = true;
  getAudioContext();
}

/** Immediately stops the scene loop and mutes all future cues. */
export function disableArcadeAudio() {
  audioEnabled = false;
  if (musicTimer !== null) clearInterval(musicTimer);
  musicTimer = null;
  musicScene = null;
  musicStep = 0;
  if (audioContext?.state === "running") {
    const now = audioContext.currentTime;
    const silence = audioContext.createGain();
    silence.gain.setValueAtTime(0, now);
    silence.connect(audioContext.destination);
  }
}
