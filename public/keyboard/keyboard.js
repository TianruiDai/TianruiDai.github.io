import { KeyPlayer } from './sound.js?v=audio6';
import { NativePlayer } from './native.js?v=audio6';

const byId = id => document.getElementById(id);
const engine = byId('engine'), diagnostics = byId('diagnostics');
const probe = byId('probe'), signal = byId('signal'), device = byId('device');
const url = new URL(location.href);
const webSupported = !!(window.AudioContext || window.webkitAudioContext);
if (!webSupported) engine.options[0].disabled = true;
if (!webSupported || url.searchParams.get('audio') === 'native') engine.value = 'native';
if (url.searchParams.has('test')) diagnostics.open = true;
function createPlayer() {
  return engine.value === 'native' ? new NativePlayer() : new KeyPlayer();
}
let player = createPlayer();
const entry = byId('entry'), play = byId('play'), speed = byId('speed');
const status = byId('status'), preview = byId('preview'), clear = byId('clear');
const volume = byId('volume'), mute = byId('mute'), theme = byId('theme');
const root = document.documentElement;

function label(button, text) {
  button.setAttribute('aria-label', text);
  button.title = text;
}
function applyTheme() {
  const night = root.dataset.theme === 'night';
  label(theme, night ? '切换到日间' : '切换到夜间');
  document.querySelector('meta[name="theme-color"]').content = night ? '#131918' : '#f6f8f7';
}
applyTheme();
theme.onclick = event => {
  root.dataset.theme = root.dataset.theme === 'night' ? 'day' : 'night';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { /* Storage is optional. */ }
  applyTheme();
  if (event.detail) focusEditor();
};

document.addEventListener('pointerdown', event => {
  if (diagnostics.open && !diagnostics.contains(event.target)) diagnostics.open = false;
});
document.addEventListener('keydown', event => {
  if (diagnostics.open && event.key === 'Escape' && !event.isComposing) {
    diagnostics.open = false;
    diagnostics.querySelector('summary').focus();
  }
});
diagnostics.addEventListener('toggle', () => {
  if (diagnostics.open) return;
  probe.pause();
  if (url.searchParams.has('test')) {
    url.searchParams.delete('test');
    history.replaceState(null, '', url);
  }
});
const held = new Set();
let playing = false, composing = false, compositionHasKeys = false;
let physical = false, previous = '', idleTimer;
const caps = new Map();
const rows = [
  ['Esc','1','2','3','4','5','6','7','8','9','0','-','=','⌫:2','Del'],
  ['Tab:1.5',...'qwertyuiop[]','\\:1.5','Home'],
  ['Caps:1.75',..."asdfghjkl;'",'Enter:2.25','PgUp'],
  ['Shift:2.25',...'zxcvbnm,./','Shift:1.75','↑','PgDn'],
  ['Ctrl:1.25','Win:1.25','Alt:1.25','Space:6.25','Alt','Fn','Ctrl','←','↓','→'],
];
// Portrait uses 12.5 units per row. Keep the original keys in the DOM
// so changing orientation never interrupts a playing sequence.
const compact = {
  '-': 0, '=': 0, '⌫:2': 1.5, Del: 0,
  '[': 0, ']': 0, '\\:1.5': 1, Home: 0,
  'Caps:1.75': 1.5, ';': 0, "'": 0, 'Enter:2.25': 2, PgUp: 0,
  'Shift:2.25': 1.5, 'Shift:1.75': 0, PgDn: 0,
  'Space:6.25': 5.75, Alt: 0, Fn: 0, Ctrl: 0,
};
const glyphs = {
  '⌫': 'M9 5h12v14H9l-7-7z M11 9l6 6m0-6-6 6',
  Enter: 'M20 5v10H4m6-6-6 6 6 6',
  Tab: 'M3 12h14m-6-6 6 6-6 6M21 5v14',
  Caps: 'M4 13l8-9 8 9h-4v3H8v-3zM8 20h8',
  Shift: 'M3 13l9-10 9 10h-5v7H8v-7z',
  Win: 'M4 4h16v16H4zM4 12h16M12 4v16',
  '↑': 'M12 20V4m-6 6 6-6 6 6',
  '↓': 'M12 4v16m-6-6 6 6 6-6',
  '←': 'M20 12H4m6-6-6 6 6 6',
  '→': 'M4 12h16m-6-6 6 6-6 6',
};
for (const labels of rows) {
  const row = document.createElement('div');
  row.className = 'row';
  for (const spec of labels) {
    const [key, weight = '1'] = spec.split(':');
    const cap = document.createElement('button');
    cap.type = 'button';
    cap.tabIndex = -1;
    cap.setAttribute('aria-label', key);
    cap.addEventListener('mousedown', event => event.preventDefault());
    cap.addEventListener('click', () => tapCap(key, cap));
    cap.className = 'cap';
    cap.style.setProperty('--weight', weight);
    const small = compact[spec];
    if (small === 0) cap.classList.add('compact-hide');
    else if (small) cap.style.setProperty('--compact', small);
    const face = document.createElement('span');
    face.setAttribute('aria-hidden', 'true');
    if (key === 'Space') cap.classList.add('space');
    else if (glyphs[key]) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const path = document.createElementNS(svg.namespaceURI, 'path');
      svg.setAttribute('viewBox', '0 0 24 24');
      path.setAttribute('d', glyphs[key]);
      svg.append(path);
      face.append(svg);
    } else face.textContent = key.length === 1 ? key.toUpperCase() : key;
    cap.append(face);
    if (key !== 'Space' && (key.length > 1 || glyphs[key])) cap.classList.add('fn');
    if (key === 'Esc' || key === 'Enter') cap.classList.add('accent');
    caps.set(key.toLowerCase(), cap);
    row.append(cap);
  }
  byId('keys').append(row);
}

function highlight(key, duration) {
  const cap = caps.get(key);
  if (!cap) return;
  clearTimeout(cap.fade);
  cap.classList.add('down');
  cap.fade = setTimeout(() => cap.classList.remove('down'), duration + 35);
}

caps.set('backspace', caps.get('⌫'));
const codes = {
  Space: 'space', Enter: 'enter', NumpadEnter: 'enter', Backspace: 'backspace',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
};
function keyName(code) {
  if (codes[code]) return codes[code];
  if (/^(Key[A-Z]|Digit\d|Numpad\d)$/.test(code)) return code.slice(-1).toLowerCase();
}

// Keep native input and IME behavior. Pointer-operated controls return
// focus to the editor on desktop without raising the mobile keyboard.
function focusEditor() {
  if (matchMedia('(pointer: fine)').matches) entry.focus({preventScroll: true});
}
function tapCap(label, cap) {
  const special = {Space: ' ', Enter: '\n'};
  const letter = label.length === 1 && !'⌫↑↓←→'.includes(label);
  const key = label === '⌫' ? 'backspace' : label.toLowerCase();
  const value = letter ? label : special[label];
  if (!composing && (value || key === 'backspace')) {
    let start = entry.selectionStart;
    const end = entry.selectionEnd;
    if (key === 'backspace' && start === end && start) {
      start -= Array.from(entry.value.slice(0, start)).pop().length;
    }
    if (entry.value.length - (end - start) + (value?.length || 0) <= entry.maxLength) {
      entry.setRangeText(value || '', start, end, 'end');
      previous = entry.value;
    }
  }
  focusEditor();
  if (playing) stop();
  controls();
  live(key);
  if (caps.get(key) !== cap) {
    cap.classList.add('down');
    setTimeout(() => cap.classList.remove('down'), 105);
  }
  run(active => active.tap(key));
}

function controls() {
  byId('count').textContent = entry.value.length;
  label(play, playing ? '停止' : entry.value ? '回放' : '试听示例');
  play.querySelector('path').setAttribute('d', playing ? 'M6 6h12v12H6z' : 'm7 5 11 7-11 7z');
  speed.disabled = playing;
  clear.disabled = !entry.value;
}
function stop(message = '') {
  player.stop();
  held.clear();
  clearTimeout(idleTimer);
  for (const cap of caps.values()) cap.classList.remove('down');
  playing = false;
  document.body.dataset.mode = 'idle';
  controls();
  preview.textContent = '';
  status.textContent = message;
}
function soundError(error, source) {
  if (source !== player || error?.name === 'AbortError') return;
  const blocked = error?.name === 'NotAllowedError';
  if (engine.value === 'web') {
    engine.value = 'native';
    changePlayer();
    stop('已切换到兼容模式，请点播放按钮重试。');
  } else {
    stop(blocked ? '浏览器限制了播放，请点下方播放器。' : '音频未能启动，请测试下方原声。');
  }
  diagnostics.open = true;
}

function run(task) {
  const source = player;
  if (!probe.paused) probe.pause();
  try { Promise.resolve(task(source)).catch(error => soundError(error, source)); }
  catch (error) { soundError(error, source); }
}
function sequence(text) {
  if (!text) return;
  stop();
  playing = true;
  document.body.dataset.mode = 'play';
  controls();
  run(active => active.play(text, {
    speed: +speed.value,
    onKey: highlight,
    onText: (done, pending) => {
      preview.textContent = done + pending;
      preview.scrollTop = preview.scrollHeight;
    },
    onEnd: () => stop(),
  }));
}
function live(key) {
  if (playing) stop();
  highlight(key, 70);
  document.body.dataset.mode = 'live';
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { document.body.dataset.mode = 'idle'; }, 600);
}

// A physical key already supplies its own sound. Do not also sonify the
// text committed by its input event or by the same IME composition.
entry.addEventListener('pointerdown', () => {
  if (playing) stop();
  run(active => active.unlock());
});
entry.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !composing) { stop(); return; }
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const key = keyName(event.code);
  if (!key) return;
  physical = true;
  if (composing || event.isComposing) compositionHasKeys = true;
  live(key);
  if (!held.has(key)) {
    held.add(key);
    run(active => active.press(key));
  } else if (event.repeat) run(active => active.tap(key));
});
entry.addEventListener('keyup', event => {
  const key = keyName(event.code);
  if (held.delete(key)) run(active => active.release(key));
  physical = held.size > 0;
});
entry.addEventListener('blur', () => {
  for (const key of held) run(active => active.release(key));
  held.clear();
  physical = false;
});
entry.addEventListener('compositionstart', () => {
  composing = true;
  compositionHasKeys = physical;
  if (playing) stop();
});

// Mobile IMEs and paste can emit only a committed text change. Compare
// against the last committed value to ignore duplicate composition events.
function committed(fromKey) {
  const value = entry.value, old = previous;
  previous = value;
  if (value === old) return;
  controls();
  if (fromKey) return;
  let i = 0, a = old.length, b = value.length;
  while (i < a && i < b && old[i] === value[i]) i++;
  while (a > i && b > i && old[a - 1] === value[b - 1]) { a--; b--; }
  const added = value.slice(i, b);
  const single = added === ' ' ? 'space' : added === '\n' ? 'enter' : added.toLowerCase();
  if (!added || (single.length === 1 && caps.has(single)) || single === 'space' || single === 'enter') {
    const key = single || 'backspace';
    live(key);
    run(active => active.tap(key));
  } else sequence(added);
}
entry.addEventListener('compositionend', () => {
  composing = false;
  committed(compositionHasKeys);
  compositionHasKeys = false;
});
entry.addEventListener('input', event => {
  if (!composing && !event.isComposing) committed(physical && event.inputType !== 'insertFromPaste');
});
play.onclick = event => {
  if (event.detail) focusEditor();
  if (playing) stop();
  else sequence(entry.value || '我是人类');
};
clear.onclick = () => {
  entry.value = previous = '';
  stop();
  entry.focus();
};
let lastVolume = volume.valueAsNumber;
function applyVolume() {
  const value = volume.valueAsNumber;
  if (value) lastVolume = value;
  label(mute, value ? '静音' : '取消静音');
  mute.classList.toggle('muted', !value);
  volume.style.setProperty('--fill', value / volume.max * 100 + '%');
  volume.setAttribute('aria-valuetext', value + '%');
  byId('level').value = value + '%';
  player.setVolume(value / 100);
}
mute.onclick = event => {
  volume.value = volume.valueAsNumber ? 0 : lastVolume;
  applyVolume();
  if (event.detail) focusEditor();
};
function changePlayer() {
  stop();
  player.dispose();
  probe.pause();
  player = createPlayer();
  applyVolume();
  if (engine.value === 'native') url.searchParams.set('audio', 'native');
  else url.searchParams.delete('audio');
  history.replaceState(null, '', url);
  if (probe.sinkId && probe.setSinkId) probe.setSinkId('').catch(() => {});
}
engine.onchange = changePlayer;
probe.volume = .55;
probe.onplay = () => {
  stop();
  signal.textContent = '正在加载青轴原声…';
};
probe.onplaying = () => { signal.textContent = '正在播放原声…'; };
probe.onended = () => { signal.textContent = ''; };
probe.onpause = () => { if (!probe.ended) signal.textContent = '原声已暂停。'; };
probe.onerror = () => { signal.textContent = '加载失败，请尝试打开原声。'; };

if (navigator.mediaDevices?.selectAudioOutput && probe.setSinkId) {
  device.hidden = false;
  device.onclick = async () => {
    try {
      const selected = await navigator.mediaDevices.selectAudioOutput();
      if (engine.value !== 'native') { engine.value = 'native'; changePlayer(); }
      await player.setSinkId(selected.deviceId);
      await probe.setSinkId(selected.deviceId);
      signal.textContent = '已选择 ' + (selected.label || '输出设备') + '，请点播放键。';
    } catch {
      signal.textContent = '未能切换，请在系统声音设置里选择输出设备。';
    }
  };
}
volume.oninput = applyVolume;
volume.addEventListener('pointerup', focusEditor);
speed.addEventListener('change', focusEditor);
// Preserve arrow keys and Tab on the slider. A letter after a keyboard
// adjustment, or after activating Play with the keyboard, starts typing.
for (const control of [volume, play, clear, speed, mute, theme, diagnostics.querySelector('summary')]) {
  control.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (event.key.length !== 1 || event.key === ' ') return;
    diagnostics.open = false;
    entry.focus({preventScroll: true});
    if (playing) stop();
    if (keyName(event.code)) run(active => active.unlock());
  });
}
applyVolume();
window.addEventListener('pagehide', () => { stop(); probe.pause(); player.dispose(); });
window.addEventListener('pageshow', event => {
  if (event.persisted) { player = createPlayer(); applyVolume(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { stop(); probe.pause(); } });
controls();
if (!diagnostics.open) focusEditor();
