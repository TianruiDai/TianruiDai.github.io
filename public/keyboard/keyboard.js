import { KeyPlayer } from './sound.js';

const byId = id => document.getElementById(id);
const player = new KeyPlayer();
const mic = byId('mic'), play = byId('play'), edit = byId('edit');
const editor = byId('editor'), entry = byId('entry'), words = byId('words');
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceEnabled = Boolean(Recognition && window.isSecureContext);
const example = words.textContent;
let last = example, mode, listening, timeout;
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
    const cap = document.createElement('div');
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

function write(committed, pending = '') {
  words.textContent = committed;
  byId('pending').textContent = pending;
  words.parentElement.scrollTop = words.parentElement.scrollHeight;
}
function state(next, message) {
  mode = next;
  document.body.dataset.mode = next;
  byId('status').textContent = message;
  byId('led').textContent = {idle:'READY', listen:'LISTEN', wait:'WAIT', play:'TYPING'}[next];
  mic.querySelector('span').textContent = {idle:'说一句',listen:'说完了',wait:'取消',play:'说下一句'}[next];
  play.querySelector('span').textContent = next === 'play' ? '停止' : last === example ? '试听示例' : '再听一遍';
  play.querySelector('path').setAttribute('d', next === 'play' ? 'M5 5h14v14H5z' : 'm6 4 13 8-13 8z');
  byId('lang').disabled = play.disabled = next === 'listen' || next === 'wait';
  byId('speed').disabled = next === 'play';
}
function toggleEditor(open) {
  editor.hidden = !open;
  edit.setAttribute('aria-expanded', String(open));
  if (open) entry.focus();
}
function cancel() {
  clearTimeout(timeout);
  const rec = listening;
  listening = null;
  rec?.abort();
  player.stop();
  for (const cap of caps.values()) cap.classList.remove('down');
}
function reset(message) {
  cancel();
  write(last);
  state('idle', message);
}
function soundError() {
  reset('音效加载失败，请检查网络后点播放按钮重试。');
}
function type(text) {
  if (!text.trim()) return reset('没有听清，请再试一次。');
  cancel();
  last = text.trim();
  toggleEditor(false);
  write('');
  state('play', '正在打字…');
  player.play(last, {
    speed: +byId('speed').value,
    onText: write,
    onKey: highlight,
    onEnd: () => state('idle', '已完成'),
  }).catch(soundError);
}

const reasons = {
  'not-allowed':'麦克风未获授权。',
  'service-not-allowed':'浏览器未启用语音识别。',
  'audio-capture':'未找到可用的麦克风。',
  'network':'无法连接到浏览器的识别服务。',
  'no-speech':'没有听到声音，请再试一次。',
  'language-not-supported':'当前浏览器不支持所选语言。',
};

function listen() {
  cancel();
  toggleEditor(false);
  const rec = listening = new Recognition();
  rec.lang = byId('lang').value;
  rec.continuous = false;
  rec.interimResults = true;
  let text = '';
  function finish() {
    if (rec !== listening) return;
    clearTimeout(timeout);
    listening = null;
    if (text) type(text);
    else reset(reasons['no-speech']);
  }
  function fail(error) {
    if (rec !== listening) return;
    reset((reasons[error] || '识别失败。') + '也可用输入法听写。');
    if (error !== 'no-speech') toggleEditor(true);
  }
  rec.onerror = event => fail(event.error);
  rec.onend = finish;
  rec.onstart = () => {
    if (rec === listening && mode === 'listen') state('listen', '请说话，停顿后自动打字。');
  };
  rec.onresult = event => {
    if (rec !== listening) return;
    const results = Array.from(event.results);
    text = results.map(result => result[0].transcript).join('').trim();
    if (results.length && results.every(result => result.isFinal)) {
      rec.stop();
      finish();
    }
  };
  state('listen', '正在启动麦克风…');
  write('');
  try {
    player.unlock().catch(() => { if (listening === rec) soundError(); });
    rec.start();
    timeout = setTimeout(() => { if (listening === rec) stopListening(); }, 45000);
  } catch { fail('service-not-allowed'); }
}

function stopListening() {
  const rec = listening;
  if (!rec) return;
  state('wait', '正在结束识别…');
  clearTimeout(timeout);
  timeout = setTimeout(() => { if (rec === listening) rec.onend(); }, 3000);
  rec.stop();
}
mic.onclick = () => {
  if (mode === 'listen') stopListening();
  else if (mode === 'wait') reset('已取消');
  else listen();
};
play.onclick = () => mode === 'play' ? reset('已停止') : type(last);
edit.onclick = () => {
  if (mode !== 'idle') reset('已停止');
  toggleEditor(editor.hidden);
};
editor.onsubmit = event => { event.preventDefault(); type(entry.value); };
byId('volume').oninput = event => player.setVolume(+event.target.value / 100);
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') { reset('已停止'); toggleEditor(false); }
});
window.addEventListener('pagehide', () => { reset('已停止'); player.dispose(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && listening) reset('已关闭麦克风');
});
mic.disabled = !voiceEnabled;
state('idle', voiceEnabled ? byId('status').textContent : '浏览器语音识别不可用，请在输入框使用输入法听写。');
if (!voiceEnabled) { editor.hidden = false; edit.setAttribute('aria-expanded', 'true'); }
