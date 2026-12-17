// Cherry MX Blue by EricsSoundschmiede (CC0). Adapted clips and source in CREDITS.txt.
const sampleRate = 48000;
const accents = {
  '，': ',', '。': '.', '、': '\\', '！': '1', '？': '/', '；': ';', '：': ';',
  '“': "'", '”': "'", '‘': "'", '’': "'", '《': ',', '》': '.', '…': '6',
  '【': '[', '】': ']', '「': '[', '」': ']', '—': '-', '–': '-', '·': "'",
  '\n': 'enter', '\r': 'enter', '\r\n': 'enter', '\t': 'space', ' ': 'space',
};
Array.from('!@#$%^&*()_+{}|:"<>?').forEach((char, i) => {
  accents[char] = "1234567890-=[]\\;',./"[i];
});

// A handful of contextual readings for common words. Original text always
// comes from the input, never by converting the pinyin back to Chinese.
const readings = {
  银行:'yin hang', 行业:'hang ye', 发行:'fa xing', 一行:'yi hang', 行列:'hang lie',
  重庆:'chong qing', 重新:'chong xin', 重复:'chong fu', 重试:'chong shi',
  音乐:'yin yue', 乐器:'yue qi', 乐队:'yue dui', 了解:'liao jie', 着急:'zhao ji',
  长度:'chang du', 长城:'chang cheng', 长江:'chang jiang', 很长:'hen chang',
  时间:'shi jian', 多长:'duo chang', 长按:'chang an', 长期:'chang qi',
  还给:'huan gei', 归还:'gui huan', 便宜:'pian yi', 觉得:'jue de', 睡觉:'shui jiao',
  调研:'diao yan', 调整:'tiao zheng', 调试:'tiao shi', 调节:'tiao jie', 声调:'sheng diao',
  数学:'shu xue', 数据:'shu ju', 得到:'de dao', 为了:'wei le', 输入:'shu ru',
};

async function asset(name, binary = false) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error(name + ' (' + response.status + ')');
  return binary ? response.arrayBuffer() : response.json();
}

async function load(ctx) {
  const [audio, keys, groups] = await Promise.all([
    asset('bank.wav?v=blue3', true).then(bytes => ctx.decodeAudioData(bytes)),
    asset('map.json?v=blue3'), asset('pinyin.json'),
  ]);
  const dictionary = new Map();
  for (const [syllable, chars] of Object.entries(groups)) {
    for (const char of chars) dictionary.set(char, syllable);
  }
  return {audio, keys, dictionary};
}

// Generate strokes lazily so that a long passage never fills the audio graph.
export function* strokes(text, dictionary, keys) {
  const chars = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('zh').segment(text), item => item.segment)
    : Array.from(text);
  const py = chars.map(c => dictionary.get(c));
  for (let i = 0; i + 1 < chars.length; ++i) {
    const pair = readings[chars[i] + chars[i + 1]];
    if (pair) [py[i], py[i + 1]] = pair.split(' ');
  }

  let committed = '';
  for (let i = 0; i < chars.length;) {
    if (py[i]) {
      let pending = '', word = '';
      for (let j = 0; j < 2 && py[i]; ++j, ++i) {
        for (const key of py[i]) {
          pending += key;
          yield {key, committed, pending, delay: 0};
        }
        word += chars[i];
      }
      committed += word;
      yield {key: 'space', committed, pending: '', delay: .049};
    } else {
      const char = chars[i++];
      committed += char;
      const normalized = char.normalize('NFKC').toLowerCase();
      const key = accents[char] || accents[normalized] || normalized;
      const delay = /[。！？.!?\n]/.test(char) ? .25 : /[，、；：,;:]/.test(char) ? .16 : 0;
      yield {key: Object.hasOwn(keys, key) ? key : 'space', committed, pending: '', delay};
    }
  }
}

export class KeyPlayer {
  constructor() {
    this.volume = 1.8;
    this.sources = new Set();
    this.held = new Map();
    this.version = 0;
  }

  // Call directly from a user gesture to enable Web Audio.
  async unlock() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return Promise.reject(new Error('此浏览器不支持 Web Audio'));
      const ctx = this.ctx = new Audio({latencyHint: 'interactive'});
      this.output = ctx.createGain();
      this.releases = ctx.createGain();
      this.releases.gain.value = 1.22;
      this.releases.connect(this.output);
      // A little extra presence for small speakers. Reserve headroom for
      // overlapping keys before the shaper (its input is clamped to ±1).
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2800;
      presence.Q.value = 1;
      presence.gain.value = 1;
      this.output.gain.value = this.volume / 4;
      const limit = ctx.createWaveShaper();
      limit.curve = Float32Array.from({length: 8193}, (_, i) =>
        .74 * Math.tanh(1.32 * 4 * (i / 4096 - 1)));
      this.output.connect(presence);
      presence.connect(limit);
      limit.connect(ctx.destination);
    }
    const ctx = this.ctx;
    const resumed = ctx.state === 'running' ? undefined : ctx.resume();
    if (!this.ready) {
      this.ready = load(ctx).catch(err => {
        if (ctx === this.ctx) this.ready = null;
        throw err;
      });
    }
    if (this.loading) return this.loading;
    const startup = Promise.all([this.ready, resumed]).then(([bank]) => bank);
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Audio startup timed out')), 9000);
    });
    this.loading = Promise.race([startup, deadline]).finally(() => {
      clearTimeout(timer);
      if (this.ctx === ctx) this.loading = null;
    });
    return this.loading;
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.max(0, Math.min(2, value));
    if (!this.output) return;
    const gain = this.output.gain;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    if (!this.volume) gain.setValueAtTime(0, now);
    else gain.setTargetAtTime(this.volume / 4, now, .005);
  }

  // Offsets are 48 kHz source samples even when the device runs at 44.1 kHz.
  _strike(audio, when, [offset, length], target = this.output) {
    const source = this.ctx.createBufferSource();
    source.buffer = audio;
    source.connect(target);
    this.sources.add(source);
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
    };
    source.start(when, offset / sampleRate, length / sampleRate);
    return when + length / sampleRate;
  }

  async _down(key) {
    const version = this.version;
    const {audio, keys} = await this.unlock();
    if (version !== this.version) return;
    const normalized = key.normalize('NFKC').toLowerCase();
    const name = accents[key] || accents[normalized] || normalized;
    const [down, up] = Object.hasOwn(keys, name) ? keys[name] : keys.space;
    const when = this.ctx.currentTime;
    this._strike(audio, when, down);
    return {version, audio, when, up};
  }

  _up(note, delay) {
    if (!note || note.version !== this.version) return;
    this._strike(note.audio, Math.max(this.ctx.currentTime, note.when + delay), note.up, this.releases);
  }

  async press(key) {
    if (this.held.has(key)) return;
    // Store the pending press synchronously: keyup may arrive before decoding.
    const pending = this._down(key);
    this.held.set(key, pending);
    try {
      await pending;
    } catch (error) {
      if (this.held.get(key) === pending) this.held.delete(key);
      throw error;
    }
  }

  async release(key) {
    const pending = this.held.get(key);
    if (!pending) return;
    this.held.delete(key);
    this._up(await pending, .028);
  }

  async tap(key) {
    this._up(await this._down(key), .055 + Math.random() * .033);
  }

  stop() {
    ++this.version;
    this.held.clear();
    clearInterval(this.timer);
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
  }

  dispose() {
    this.stop();
    this.releases?.disconnect();
    this.output?.disconnect();
    this.ctx?.close().catch(() => {});
    this.loading = this.ready = this.releases = this.output = this.ctx = null;
  }

  async play(text, {onKey, onText, onEnd, speed = 1} = {}) {
    this.stop();
    const version = this.version;
    const {audio, keys, dictionary} = await this.unlock();
    if (version !== this.version) return;

    const ctx = this.ctx;
    const rate = Number.isFinite(+speed) ? Math.max(.25, Math.min(4, +speed)) : 1;
    const sequence = strokes(String(text ?? ''), dictionary, keys);
    const queue = [];
    let next = ctx.currentTime + .036, finish = next, done = false;

    const tick = () => {
      if (version !== this.version) return;
      const now = ctx.currentTime;
      // Recover gracefully from a throttled background tab.
      if (next < now) next = now + .016;
      while (!done && next < now + .28) {
        const stroke = sequence.next();
        if (stroke.done) { done = true; break; }
        const event = stroke.value;
        const [press, release] = keys[event.key];
        const hold = Math.max(.028, (.056 + Math.random() * .033) / Math.sqrt(rate));
        finish = Math.max(finish, this._strike(audio, next, press),
          this._strike(audio, next + hold, release, this.releases));
        queue.push({...event, when: next, hold});
        next += (.085 + Math.random() * .052 + event.delay) / rate;
      }
      const heard = ctx.getOutputTimestamp?.().contextTime || now;
      while (queue.length && queue[0].when <= heard + .006) {
        const event = queue.shift();
        onKey?.(event.key, Math.round(event.hold * 1000));
        if (version !== this.version) return;
        onText?.(event.committed, event.pending);
        if (version !== this.version) return;
      }
      if (done && !queue.length && heard >= finish) {
        clearInterval(this.timer);
        onEnd?.();
      }
    };
    this.timer = setInterval(tick, 12);
    tick();
  }
}
