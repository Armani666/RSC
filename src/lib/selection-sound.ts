let context: AudioContext | null = null;

export function playCashRegisterSound() {
  if (typeof window === "undefined" || !window.AudioContext) return;
  try {
    context ??= new window.AudioContext();
    if (context.state === "suspended") void context.resume();
    const start = context.currentTime;
    for (const [frequency, offset, duration, volume] of [
      [1046.5, 0, 0.12, 0.045],
      [1568, 0.055, 0.22, 0.035],
      [2093, 0.09, 0.18, 0.022],
    ]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start + offset);
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(volume, start + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start + offset);
      oscillator.stop(start + offset + duration + 0.02);
    }
  } catch {
    // Sound feedback is optional; unsupported audio must not block ticket selection.
  }
}
