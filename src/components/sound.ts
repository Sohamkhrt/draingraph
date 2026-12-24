/** Rain hiss and an alert chime, synthesised in the browser. No audio files. */
export interface Sound {
  /** 0..1 */
  rain: (level: number) => void;
  alert: () => void;
  close: () => void;
}

export function createSound(): Sound {
  const audio = new AudioContext();
  const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  const volume = audio.createGain();
  volume.gain.value = 0;
  source.connect(filter).connect(volume).connect(audio.destination);
  source.start();

  return {
    rain: (level) => volume.gain.setTargetAtTime(level * 0.12, audio.currentTime, 0.3),
    alert: () => {
      [880, 660].forEach((frequency, i) => {
        const at = audio.currentTime + i * 0.16;
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(0.14, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
        tone.connect(gain).connect(audio.destination);
        tone.start(at);
        tone.stop(at + 0.16);
      });
    },
    close: () => void audio.close(),
  };
}
