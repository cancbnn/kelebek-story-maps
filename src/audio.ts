import type { Habitat } from "@/data";

const BASE = import.meta.env.BASE_URL;

function ambientUrlFor(habitat: Habitat): string {
  const file =
    habitat === "kiyi" || habitat === "sulak"
      ? "sounds/stream-water.mp3"
      : habitat === "alpin" || habitat === "kayalik"
        ? "sounds/gale-wind.mp3"
        : "sounds/forest-ambience.mp3";
  return `${BASE}${file}`;
}

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let ambientEl: HTMLAudioElement | null = null;
let activeHabitat: Habitat | null = null;
let is3DActive = false;
let isMuted = false;
let retryHandler: (() => void) | null = null;
let breezeTimer: number | null = null;
let accentTimer: number | null = null;
let breezePhase = 0;

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  if (!noiseBuffer && audioCtx) {
    // Yumuşak pembe gürültü tamponu (kanat hışırtısı ve hafif hava esintisi için)
    const length = Math.floor(audioCtx.sampleRate * 0.5);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.018) * 1.6;
    }
    noiseBuffer = buffer;
  }
  return audioCtx;
}

function ensureAmbientElement(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!ambientEl) {
    ambientEl = new Audio();
    ambientEl.loop = true;
    ambientEl.preload = "auto";
  }
  return ambientEl;
}

function clearRetryListener() {
  if (retryHandler) {
    window.removeEventListener("pointerdown", retryHandler);
    retryHandler = null;
  }
}

function clearTimers() {
  clearRetryListener();
  if (breezeTimer !== null) {
    window.clearInterval(breezeTimer);
    breezeTimer = null;
  }
  if (accentTimer !== null) {
    window.clearTimeout(accentTimer);
    accentTimer = null;
  }
}

/** Uzak dağ kuşu / cırcır veya su parıltısı gibi çok hafif prosedürel doğa dokusu. */
function playNatureAccent(habitat: Habitat) {
  if (!is3DActive || isMuted) return;
  const ctx = audioCtx;
  if (!ctx || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const isWater = habitat === "kiyi" || habitat === "sulak";

  if (isWater && noiseBuffer) {
    // Yumuşak esinti/akarsu parıltısı
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400 + Math.random() * 500, now);
    filter.frequency.exponentialRampToValueAtTime(900, now + 0.35);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.018, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.2, 0.4);
    return;
  }

  // Çok hafif, uzak yayla kuşu/böcek armoniği (iki kısa nota)
  const baseHz =
    habitat === "orman"
      ? 2350 + Math.random() * 480
      : 2780 + Math.random() * 520;
  for (let i = 0; i < 2; i++) {
    const t0 = now + i * (0.14 + Math.random() * 0.08);
    const osc = ctx.createOscillator();
    osc.type = i === 0 ? "sine" : "triangle";
    const startHz = baseHz * (i === 0 ? 1 : 1.12);
    osc.frequency.setValueAtTime(startHz, t0);
    osc.frequency.exponentialRampToValueAtTime(
      startHz * (0.86 + Math.random() * 0.22),
      t0 + 0.14,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.006, t0 + 0.024);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.18);
  }
}

function scheduleNextAccent() {
  if (!is3DActive || !activeHabitat) return;
  const delayMs = 4200 + Math.random() * 4800;
  accentTimer = window.setTimeout(() => {
    if (!is3DActive || !activeHabitat) return;
    playNatureAccent(activeHabitat);
    scheduleNextAccent();
  }, delayMs);
}

/**
 * Kullanıcı "3B sahneyi aç" veya "Otomatik sunum" düğmesine bastığı anda
 * tarayıcı ses iznini senkron olarak açar; gerçek ses yalnızca 3B sahne
 * açıldığında (startSceneAudio) başlar.
 */
export function unlockSceneAudio(habitat?: Habitat) {
  ensureContext();
  const el = ensureAmbientElement();
  if (!el) return;
  if (habitat) {
    const targetSrc = ambientUrlFor(habitat);
    if (!el.src.endsWith(targetSrc)) {
      el.src = targetSrc;
    }
  }
  if (!is3DActive && el.src) {
    el.muted = true;
    el.volume = 0;
    void el
      .play()
      .then(() => {
        if (!is3DActive) {
          el.pause();
          el.currentTime = 0;
        }
      })
      .catch(() => {});
  }
}

export function isSceneAudioMuted(): boolean {
  return isMuted;
}

export function setSceneAudioMuted(muted: boolean) {
  isMuted = muted;
  if (muted) {
    clearRetryListener();
    if (ambientEl) {
      ambientEl.muted = true;
    }
    return;
  }
  if (is3DActive && activeHabitat && ambientEl) {
    ensureContext();
    ambientEl.muted = false;
    ambientEl.volume = 0.23;
    if (ambientEl.paused) {
      void ambientEl.play().catch(() => {});
    }
  }
}

/** 3B sahne görünümü açıldığında katmanlı ortam ve kanat seslerini başlatır. */
export function startSceneAudio(habitat: Habitat) {
  is3DActive = true;
  activeHabitat = habitat;
  clearTimers();
  clearRetryListener();
  ensureContext();
  const el = ensureAmbientElement();
  if (!el) return;

  const targetSrc = ambientUrlFor(habitat);
  if (!el.src.endsWith(targetSrc)) {
    el.src = targetSrc;
  }
  el.muted = isMuted;
  el.volume = 0.23;
  el.loop = true;

  if (!isMuted) {
    void el
      .play()
      .then(() => {
        if (!is3DActive || isMuted) {
          el.pause();
          el.currentTime = 0;
        }
      })
      .catch(() => {
        if (!is3DActive || activeHabitat !== habitat || isMuted) return;
        clearRetryListener();
        retryHandler = () => {
          clearRetryListener();
          if (!is3DActive || activeHabitat !== habitat || isMuted) return;
          ensureContext();
          el.muted = false;
          el.volume = 0.23;
          void el.play().catch(() => {});
        };
        window.addEventListener("pointerdown", retryHandler, { once: true });
      });
  }

  // Organik rüzgâr/su nefes modülasyonu (0.19 .. 0.28)
  breezePhase = Math.random() * Math.PI * 2;
  breezeTimer = window.setInterval(() => {
    if (!is3DActive || !ambientEl || ambientEl.muted) return;
    breezePhase += 0.22;
    const wave =
      Math.sin(breezePhase) * 0.65 + Math.sin(breezePhase * 0.41 + 1.2) * 0.35;
    ambientEl.volume = Math.max(0.19, Math.min(0.28, 0.235 + wave * 0.045));
  }, 240);

  scheduleNextAccent();
}

/** 3B sahneden çıkıldığında tüm sesleri ve zamanlayıcıları durdurur. */
export function stopSceneAudio() {
  is3DActive = false;
  activeHabitat = null;
  clearTimers();
  clearRetryListener();
  if (ambientEl) {
    ambientEl.pause();
    ambientEl.currentTime = 0;
  }
}

/**
 * Her aşağı kanat vuruşunda hafif, kâğıtsı doğal kanat çırpma sesi üretir.
 * Yalnızca 3B sahne aktifken çalışır.
 */
export function triggerWingFlapSound(intensity = 0.6, wingSpanCm = 3.4) {
  if (!is3DActive || isMuted || intensity <= 0.05) return;
  const ctx = audioCtx;
  if (!ctx || ctx.state !== "running" || !noiseBuffer) return;

  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const baseFreq =
    Math.max(290, 590 - wingSpanCm * 48) + (Math.random() - 0.5) * 45;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(baseFreq * 1.15, now);
  bandpass.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.085);
  bandpass.Q.value = 1.45;

  const gain = ctx.createGain();
  const peak = Math.min(0.11, 0.045 * intensity);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

  src.connect(bandpass);
  bandpass.connect(gain);
  gain.connect(ctx.destination);

  src.start(now, Math.random() * 0.25, 0.11);
}
