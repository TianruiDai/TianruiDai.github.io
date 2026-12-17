// Independent HTML-media path. All recordings and text stay on this origin.
import { strokes } from './sound.js?v=audio6';

const hz = 24000;
function wav(samples) {
  const data = new DataView(new ArrayBuffer(44));
  const tag = (at, text) => [...text].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)));
  const u32 = (at, n) => data.setUint32(at, n, true);
  const u16 = (at, n) => data.setUint16(at, n, true);
  tag(0, 'RIFF'); u32(4, 36 + samples.byteLength); tag(8, 'WAVEfmt ');
  u32(16, 16); u16(20, 1); u16(22, 1); u32(24, hz); u32(28, hz * 2);
  u16(32, 2); u16(34, 16); tag(36, 'data'); u32(40, samples.byteLength);
  return URL.createObjectURL(new Blob([data, samples], {type: 'audio/wav'}));
}

async function read(name, binary = false) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error(name + ' (' + response.status + ')');
  return binary ? response.arrayBuffer() : response.json();
}

async function load() {
  const [bytes, keys, groups] = await Promise.all([
    read('bank.wav?v=blue3', true), read('map.json?v=blue3'), read('pinyin.json'),
  ]);
  const h = new DataView(bytes);
  if (h.getUint16(20,true) !== 1 || h.getUint16(22,true) !== 1 ||
      h.getUint32(24,true) !== 48000 || h.getUint16(34,true) !== 16 ||
      h.getUint32(36) !== 0x64617461) throw new Error('键音格式不符');
  const pcm = new Int16Array(bytes, 44);
  const clips = new Map();
  // Low-pass before halving the sample rate. Bake in headroom and gain since
  // HTMLMediaElement.volume cannot amplify and some phones ignore it.
  for (const pair of Object.values(keys)) {
    pair.forEach(([offset, count], side) => {
      if (clips.has(offset)) return;
      if (offset + count > pcm.length) throw new Error('键音数据不完整');
      const part = pcm.subarray(offset, offset + count);
      const out = new Int16Array(count >> 1);
      for (let i = 0; i < out.length; i++) {
        const j = i * 2;
        const sample = ((part[j-1] || 0) + 2 * part[j] + part[j+1]) / 131072;
        out[i] = Math.round(28400 * Math.tanh(sample * (side ? 3.3 : 2.7)));
      }
      clips.set(offset, out);
    });
  }
  const dictionary = new Map();
  for (const [syllable, chars] of Object.entries(groups)) {
    for (const char of chars) dictionary.set(char, syllable);
  }
  return {keys, dictionary, clips};
}

function mix(dest, start, clip) {
  for (let i = 0; i < clip.length; i++) {
    const n = start + i;
    dest[n] = Math.max(-32767, Math.min(32767, dest[n] + clip[i]));
  }
}

function render(bank, text, speed) {
  const rate = Number.isFinite(+speed) ? Math.max(.25, Math.min(4, +speed)) : 1;
  const queue = [];
  let when = .045, length = 0;
  for (const event of strokes(text, bank.dictionary, bank.keys)) {
    const hold = Math.max(.028, (.056 + Math.random() * .033) / Math.sqrt(rate));
    const [down, up] = bank.keys[event.key].map(([id]) => bank.clips.get(id));
    const a = Math.round(when * hz), b = Math.round((when + hold) * hz);
    length = Math.max(length, a + down.length, b + up.length);
    queue.push({...event, when, hold, a, b, down, up});
    when += (.085 + Math.random() * .052 + event.delay) / rate;
  }
  const pcm = new Int16Array(length + 1200);
  for (const event of queue) {
    mix(pcm, event.a, event.down);
    mix(pcm, event.b, event.up);
  }
  return {queue, url: wav(pcm)};
}

export class NativePlayer {
  constructor() {
    this.volume = 1.8;
    this.version = this.index = 0;
    this.held = new Map();
    this.urls = new Map();
    this.track = new Audio();
    this.voices = Array.from({length: 8}, () => new Audio());
    this.media = [this.track, ...this.voices];
    this.setVolume(this.volume);
    this._load().catch(() => {}); // A gesture can retry a failed preload.
  }

  _load() {
    if (!this.ready) {
      this.ready = load().then(bank => this.bank = bank).catch(error => {
        this.ready = null;
        throw error;
      });
    }
    return this.ready;
  }

  // Start a short zero-valued WAV synchronously if data is still in flight.
  _prime(audio) {
    if (!audio.paused || audio.src) return;
    this.silence ||= wav(new Int16Array(1200));
    audio.src = this.silence;
    audio.play().catch(() => {});
  }

  unlock() {
    this._prime(this.track);
    this._prime(this.voices[this.index]);
    return this._load();
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.max(0, Math.min(2, value));
    for (const audio of this.media) {
      audio.muted = !this.volume;
      audio.volume = this.volume / 2;
    }
  }

  async setSinkId(id) {
    if (!this.track.setSinkId) throw new Error('此浏览器不支持指定扬声器');
    await Promise.all(this.media.map(audio => audio.setSinkId(id)));
  }

  _sample(key, kind) {
    const name = String(key).normalize('NFKC').toLowerCase();
    const pair = Object.hasOwn(this.bank.keys, name) ? this.bank.keys[name] : this.bank.keys.space;
    const [[a], [b]] = pair;
    const token = a + ':' + kind;
    if (!this.urls.has(token)) {
      const down = this.bank.clips.get(a), up = this.bank.clips.get(b);
      const offset = Math.round(.072 * hz);
      const len = kind === 'tap' ? Math.max(down.length, offset + up.length)
        : kind === 'press' ? down.length : up.length;
      const pcm = new Int16Array(len + 480);
      if (kind !== 'release') mix(pcm, 120, down);
      if (kind !== 'press') mix(pcm, 120 + (kind === 'tap' ? offset : 0), up);
      this.urls.set(token, wav(pcm));
    }
    return this.urls.get(token);
  }

  async _hit(key, kind) {
    const version = this.version;
    const audio = this.voices[this.index];
    this.index = (this.index + 1) % this.voices.length;
    const serial = audio.serial = (audio.serial || 0) + 1;
    if (!this.bank) {
      this._prime(audio);
      await this._load();
    }
    if (version !== this.version || serial !== audio.serial) return;
    audio.src = this._sample(key, kind);
    try {
      await audio.play();
      return performance.now();
    } catch (error) {
      if (version === this.version && serial === audio.serial) throw error;
    }
  }

  async press(key) {
    if (this.held.has(key)) return;
    const pending = this._hit(key, 'press');
    this.held.set(key, pending);
    try { await pending; }
    catch (error) {
      if (this.held.get(key) === pending) this.held.delete(key);
      throw error;
    }
  }

  async release(key) {
    const pending = this.held.get(key);
    if (!pending) return;
    this.held.delete(key);
    const version = this.version;
    const started = await pending;
    if (started == null || version !== this.version) return;
    const wait = started + 28 - performance.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    if (version === this.version) await this._hit(key, 'release');
  }

  tap(key) { return this._hit(key, 'tap'); }

  async play(text, {onKey, onText, onEnd, speed = 1} = {}) {
    this.stop();
    const version = this.version, audio = this.track;
    if (!this.bank) {
      this._prime(audio);
      await this._load();
    }
    if (version !== this.version) return;
    const {queue, url} = render(this.bank, String(text ?? ''), speed);
    this.trackURL = url;
    audio.src = url;
    let cursor = 0;
    const sync = time => {
      while (version === this.version && cursor < queue.length && queue[cursor].when <= time) {
        const event = queue[cursor++];
        onKey?.(event.key, Math.round(event.hold * 1000));
        if (version === this.version) onText?.(event.committed, event.pending);
      }
    };
    audio.onended = () => {
      sync(Infinity);
      if (version !== this.version) return;
      this._detach();
      onEnd?.();
    };
    try {
      await audio.play();
      if (version === this.version && this.trackURL === url) {
        this.timer = setInterval(() => sync(audio.currentTime + .005), 12);
      }
    } catch (error) {
      if (version !== this.version) return;
      this._detach();
      throw error;
    }
  }

  _detach() {
    clearInterval(this.timer);
    this.track.onended = null;
    if (this.trackURL) {
      this.track.removeAttribute('src');
      this.track.load();
      URL.revokeObjectURL(this.trackURL);
      this.trackURL = null;
    }
  }

  stop() {
    ++this.version;
    this.held.clear();
    for (const audio of this.media) audio.pause();
    this._detach();
  }

  dispose() {
    this.stop();
    for (const audio of this.media) {
      audio.removeAttribute('src');
      audio.load();
    }
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    if (this.silence) URL.revokeObjectURL(this.silence);
    this.silence = null;
  }
}
