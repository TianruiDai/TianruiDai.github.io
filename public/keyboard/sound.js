// Verve68 HE by a1. ☆ (CC BY 4.0), adapted PCM clips. Sources in CREDITS.txt.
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
// comes from the transcript, never by converting the pinyin back to Chinese.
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
    asset('bank.wav', true).then(bytes => ctx.decodeAudioData(bytes)),
    asset('map.json'), asset('pinyin.json'),
  ]);
  const dictionary = new Map();
  for (const [syllable, chars] of Object.entries(groups)) {
    for (const char of chars) dictionary.set(char, syllable);
  }
  return {audio, keys, dictionary};
}

// Generate strokes lazily so that a long dictation never fills the audio graph.
function* strokes(text, dictionary, keys) {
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
    this.volume = .75;
    this.sources = new Set();
    this.version = 0;
  }

  // Call directly from a button/touch handler, before waiting for recognition.
  unlock() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return Promise.reject(new Error('此浏览器不支持 Web Audio'));
      const ctx = this.ctx = new Audio({latencyHint: 'interactive'});
      this.output = ctx.createGain();
      this.output.gain.value = this.volume;
      this.output.connect(ctx.destination);
    }
    const ctx = this.ctx;
    const resumed = ctx.state === 'running' ? undefined : ctx.resume();
    if (!this.ready) {
      this.ready = load(ctx).catch(err => {
        if (ctx === this.ctx) this.ready = null;
        throw err;
      });
    }
    return Promise.all([this.ready, resumed]).then(([bank]) => bank);
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.max(0, Math.min(1, value));
    this.output?.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .008);
  }

  stop() {
    ++this.version;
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
    this.output?.disconnect();
    this.ctx?.close().catch(() => {});
    this.ready = this.output = this.ctx = null;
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

    // Map offsets are source PCM samples, even when decodeAudioData resamples
    // for a 44.1 kHz output device. Change inter-key timing, never sample pitch.
    const strike = (when, [offset, length]) => {
      const source = ctx.createBufferSource();
      source.buffer = audio;
      source.connect(this.output);
      this.sources.add(source);
      source.onended = () => {
        source.disconnect();
        this.sources.delete(source);
      };
      source.start(when, offset / sampleRate, length / sampleRate);
      finish = Math.max(finish, when + length / sampleRate);
    };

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
        strike(next, press);
        strike(next + hold, release);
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
