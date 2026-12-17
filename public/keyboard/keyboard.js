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
const status = byId('status'), prompt = status.textContent;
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
    cap.style.flexGrow = weight;
    if (key === 'Space') cap.classList.add('space');
    else cap.textContent = key.toUpperCase();
    if (key.length > 1 && key !== 'Space') cap.classList.add('fn');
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
  document.body.dataset.mode = playing ? 'play' : 'idle';
  byId('led').textContent = playing ? 'PLAY' : 'READY';
  play.querySelector('span').textContent = playing ? '停止' : entry.value ? '整句回放' : '试听示例';
  play.querySelector('path').setAttribute('d', playing ? 'M5 5h14v14H5z' : 'm6 4 13 8-13 8z');
  speed.disabled = playing;
  byId('clear').disabled = !entry.value && !playing;
}
function stop(message = prompt) {
  player.stop();
  held.clear();
  clearTimeout(idleTimer);
  for (const cap of caps.values()) cap.classList.remove('down');
  playing = false;
  controls();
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
  stop('加载中…');
  playing = true;
  controls();
  run(active => active.play(text, {
    speed: +speed.value,
    onKey: highlight,
    onText: (done, pending) => { status.textContent = done.slice(-15) + pending; },
    onEnd: () => stop('回放完成，继续输入即可听到键音。'),
  }));
}
function live(key) {
  if (playing) stop();
  highlight(key, 70);
  status.textContent = '实时键音';
  byId('led').textContent = 'LIVE';
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!playing) {
      byId('led').textContent = 'READY';
      status.textContent = entry.value ? '点击整句回放，听完整的按键声。' : prompt;
    }
  }, 850);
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
  if (playing) stop('已停止');
  else sequence(entry.value || entry.placeholder);
};
byId('clear').onclick = () => {
  entry.value = previous = '';
  stop();
  entry.focus();
};
function applyVolume() {
  const volume = byId('volume').valueAsNumber;
  byId('level').value = volume + '%';
  player.setVolume(volume / 100);
}
function changePlayer() {
  stop();
  player.dispose();
  probe.pause();
  player = createPlayer();
  applyVolume();
  if (engine.value === 'native') url.searchParams.set('audio', 'native');
  else url.searchParams.delete('audio');
  history.replaceState(null, '', url);
  status.textContent = engine.value === 'native' ? '兼容模式已开启，请打字或点播放。' : prompt;
  if (probe.sinkId && probe.setSinkId) probe.setSinkId('').catch(() => {});
}
engine.onchange = () => { changePlayer(); focusEditor(); };
probe.volume = .55;
probe.onplay = () => {
  stop();
  signal.textContent = '正在加载青轴原声…';
};
probe.onplaying = () => { signal.textContent = '原声正在播放，请确认扬声器是否有声。'; };
probe.onended = () => { signal.textContent = '原声播放结束。'; };
probe.onpause = () => { if (!probe.ended) signal.textContent = '原声已暂停。'; };
probe.onerror = () => { signal.textContent = '原声加载失败，请点下方链接检查音频能否打开。'; };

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
const volume = byId('volume');
volume.oninput = applyVolume;
volume.addEventListener('pointerup', focusEditor);
speed.addEventListener('change', focusEditor);
// Preserve arrow keys and Tab on the slider. A letter after a keyboard
// adjustment, or after activating Play with the keyboard, starts typing.
for (const control of [volume, play, byId('clear'), speed]) {
  control.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (event.key.length !== 1 || event.key === ' ') return;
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
focusEditor();
