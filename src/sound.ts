// A quiet shore, synthesized only after a visitor presses the sound button.
function lakeside(context: AudioContext) {
  const mix = context.createGain();
  mix.gain.value = 0;
  mix.connect(context.destination);
  const length = context.sampleRate * 6;
  const noise = context.createBuffer(2, length, context.sampleRate);
  for (let i = 0; i < 2; i++) {
    const side = noise.getChannelData(i);
    let value = 0;
    for (let j = 0; j < length; j++) {
      value = (value + 0.018 * (Math.random() * 2 - 1)) * 0.984;
      side[j] = value;
    }
  }
  const waves = context.createBufferSource();
  waves.buffer = noise;
  waves.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 840;
  const breath = context.createOscillator();
  breath.frequency.value = 0.126;
  const swell = context.createGain();
  swell.gain.value = 510;
  breath.connect(swell).connect(filter.frequency);
  waves.connect(filter).connect(mix);
  waves.start();
  breath.start();
  function note(
    pitch: number,
    delay: number,
    duration: number,
    volume: number,
  ) {
    const t = context.currentTime + delay;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.setValueAtTime(pitch, t);
    tone.frequency.exponentialRampToValueAtTime(
      pitch * 1.025,
      t + duration * 0.4,
    );
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    tone.connect(gain).connect(mix);
    tone.start(t);
    tone.stop(t + duration + 0.04);
  }
  const tones = [220, 329.63, 440, 493.88, 659.26];
  function chime() {
    const pitch = tones[Math.floor(Math.random() * tones.length)];
    note(pitch, 0, 4, 0.075);
    note(pitch * 2.01, 0.01, 1.5, 0.014);
    note(pitch * 1.5, 0.59, 3, 0.027);
  }
  chime();
  const interval = window.setInterval(chime, 7100);
  mix.gain.setTargetAtTime(0.56, context.currentTime, 0.2);
  return () => {
    clearInterval(interval);
    mix.gain.setTargetAtTime(0, context.currentTime, 0.045);
    window.setTimeout(() => void context.close(), 300);
  };
}

export function mountSound(button: HTMLButtonElement) {
  let current: { audio: AudioContext; stop: () => void } | undefined;
  document.addEventListener("visibilitychange", () => {
    if (!current) return;
    if (document.hidden) void current.audio.suspend();
    else void current.audio.resume();
  });
  const toggle = () => {
    if (current) {
      current.stop();
      current = undefined;
    } else {
      const audio = new AudioContext();
      void audio.resume();
      current = { audio, stop: lakeside(audio) };
    }
    button.setAttribute("aria-pressed", String(!!current));
  };
  button.onclick = toggle;
  return toggle;
}
