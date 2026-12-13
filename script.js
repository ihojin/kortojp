class RomajiEngine {
  constructor() {
    this.rules = new Map();
    this.prefixes = new Set();
  }

  loadTsv(tsvText) {
    this.rules.clear();
    this.prefixes.clear();
    const lines = tsvText.split(/\r?\n/);
    for (const rawLine of lines) {
      if (!rawLine.trim()) continue;
      const cols = rawLine.split("\t");
      const input = cols[0] || "";
      const output = cols[1] || "";
      const next = cols[2] || "";
      if (!input) continue;
      this.rules.set(input, { output, next });
      for (let i = 1; i < input.length; i++) {
        this.prefixes.add(input.slice(0, i));
      }
    }
    return this.rules.size;
  }

  feedChar(currentBuffer, ch) {
    let committed = "";
    let buf = currentBuffer + ch;
    let guard = 0;

    while (buf.length > 0 && guard++ < 100) {
      const exact = this.rules.get(buf);
      const hasLonger = this.prefixes.has(buf);

      if (exact && !hasLonger) {
        committed += exact.output;
        buf = exact.next;
        continue;
      }
      if (hasLonger) break;

      let matchedLen = 0;
      for (let len = buf.length - 1; len >= 1; len--) {
        if (this.rules.has(buf.slice(0, len))) {
          matchedLen = len;
          break;
        }
      }
      if (matchedLen > 0) {
        const rule = this.rules.get(buf.slice(0, matchedLen));
        committed += rule.output;
        buf = rule.next + buf.slice(matchedLen);
      } else {
        committed += buf[0];
        buf = buf.slice(1);
      }
    }
    return { committed, buffer: buf };
  }

  feedString(currentBuffer, str) {
    let committed = "";
    let buf = currentBuffer;
    for (const ch of str) {
      if (ch === " " || ch === "\n") {
        if (buf) {
          committed += this.flush(buf);
          buf = "";
        }
        committed += ch;
      } else {
        const res = this.feedChar(buf, ch);
        committed += res.committed;
        buf = res.buffer;
      }
    }
    return { committed, buffer: buf };
  }

  flush(currentBuffer) {
    if (!currentBuffer) return "";
    let committed = "";
    let buf = currentBuffer;
    let guard = 0;

    while (buf.length > 0 && guard++ < 100) {
      let matchedLen = 0;
      for (let len = buf.length - 1; len >= 1; len--) {
        if (this.rules.has(buf.slice(0, len))) {
          matchedLen = len;
          break;
        }
      }
      if (matchedLen > 0) {
        const rule = this.rules.get(buf.slice(0, matchedLen));
        committed += rule.output;
        buf = rule.next + buf.slice(matchedLen);
      } else {
        committed += buf[0];
        buf = buf.slice(1);
      }
    }
    return committed;
  }
}

// 한글 → 두벌식 영타 역변환 (모바일 입력 바용)
const CHO_KEYS = ['r','R','s','e','E','f','a','q','Q','t','T','d','w','W','c','z','x','v','g'];
const JUNG_KEYS = ['k','o','i','O','j','p','u','P','h','hk','ho','hl','y','n','nj','np','nl','b','m','ml','l'];
const JONG_KEYS = ['','r','R','rt','s','sw','sg','e','f','fr','fa','fq','ft','fx','fv','fg','a','q','qt','t','T','d','w','c','z','x','v','g'];
const JAMO_MAP = {
  'ㄱ':'r','ㄲ':'R','ㄳ':'rt','ㄴ':'s','ㄵ':'sw','ㄶ':'sg','ㄷ':'e','ㄸ':'E','ㄹ':'f',
  'ㄺ':'fr','ㄻ':'fa','ㄼ':'fq','ㄽ':'ft','ㄾ':'fx','ㄿ':'fv','ㅀ':'fg','ㅁ':'a',
  'ㅂ':'q','ㅃ':'Q','ㅄ':'qt','ㅅ':'t','ㅆ':'T','ㅇ':'d','ㅈ':'w','ㅉ':'W','ㅊ':'c',
  'ㅋ':'z','ㅌ':'x','ㅍ':'v','ㅎ':'g',
  'ㅏ':'k','ㅐ':'o','ㅑ':'i','ㅒ':'O','ㅓ':'j','ㅔ':'p','ㅕ':'u','ㅖ':'P','ㅗ':'h',
  'ㅘ':'hk','ㅙ':'ho','ㅚ':'hl','ㅛ':'y','ㅜ':'n','ㅝ':'nj','ㅞ':'np','ㅟ':'nl',
  'ㅠ':'b','ㅡ':'m','ㅢ':'ml','ㅣ':'l'
};

function hangulToDubeolsik(str) {
  let out = "";
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const idx = code - 0xAC00;
      const cho = Math.floor(idx / 588);
      const jung = Math.floor((idx % 588) / 28);
      const jong = idx % 28;
      out += CHO_KEYS[cho] + JUNG_KEYS[jung] + JONG_KEYS[jong];
    } else if (ch in JAMO_MAP) {
      out += JAMO_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

function mapEventToChar(e, isPhysicalMode) {
  if (!isPhysicalMode) {
    return (e.key && e.key.length === 1) ? e.key : null;
  }
  const code = e.code;
  const shift = e.shiftKey;
  if (code && code.startsWith('Key') && code.length === 4) {
    const ch = code[3].toLowerCase();
    return shift ? ch.toUpperCase() : ch;
  }
  const shiftDigits = {
    Digit1: '!', Digit2: '@', Digit3: '#', Digit4: '$', Digit5: '%',
    Digit6: '^', Digit7: '&', Digit8: '*', Digit9: '(', Digit0: ')'
  };
  if (code in shiftDigits) return shift ? shiftDigits[code] : code.slice(5);

  const punctMap = {
    Minus: shift ? '_' : '-', Equal: shift ? '+' : '=',
    BracketLeft: shift ? '{' : '[', BracketRight: shift ? '}' : ']',
    Semicolon: shift ? ':' : ';', Quote: shift ? '"' : "'",
    Comma: shift ? '<' : ',', Period: shift ? '>' : '.',
    Slash: shift ? '?' : '/', Backquote: shift ? '~' : '`',
    Backslash: shift ? '|' : '\\'
  };
  return punctMap[code] || null;
}

const engine = new RomajiEngine();
let committedStr = "";
let bufferStr = "";
let keyHistory = [];
let currentFileName = "google_ime_dubeolsik_jp.txt";

const editorBox = document.getElementById('editorBox');
const mobileInput = document.getElementById('mobileInput');
const placeholderText = document.getElementById('placeholderText');
const committedEl = document.getElementById('committedText');
const bufferEl = document.getElementById('bufferText');
const caretEl = document.getElementById('caret');
const statusBufferEl = document.getElementById('statusBuffer');
const statusKeyLogEl = document.getElementById('statusKeyLog');
const physicalModeToggle = document.getElementById('physicalModeToggle');
const tsvTextarea = document.getElementById('tsvTextarea');
const ruleCountBadge = document.getElementById('ruleCountBadge');
const toastEl = document.getElementById('toast');
const fileInput = document.getElementById('fileInput');
const dropZone = document.getElementById('dropZone');
const loadedFileName = document.getElementById('loadedFileName');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function getPreviewState() {
  const draft = mobileInput ? mobileInput.value : "";
  if (!draft) return { committed: committedStr, buffer: bufferStr };
  const keys = hangulToDubeolsik(draft);
  const res = engine.feedString(bufferStr, keys);
  return { committed: committedStr + res.committed, buffer: res.buffer };
}

function commitMobileDraft(flushBuffer = false) {
  if (mobileInput && mobileInput.value) {
    const keys = hangulToDubeolsik(mobileInput.value);
    const res = engine.feedString(bufferStr, keys);
    committedStr += res.committed;
    bufferStr = res.buffer;
    mobileInput.value = "";
  }
  if (flushBuffer && bufferStr) {
    committedStr += engine.flush(bufferStr);
    bufferStr = "";
  }
}

function renderEditor() {
  const { committed, buffer } = getPreviewState();
  committedEl.textContent = committed;
  bufferEl.textContent = buffer;
  statusBufferEl.textContent = buffer || '-';
  statusKeyLogEl.textContent = keyHistory.length > 0 ? keyHistory.join(' ') : '-';
  placeholderText.classList.toggle('hidden', committed.length > 0 || buffer.length > 0);
  editorBox.scrollTop = editorBox.scrollHeight;
}

function pushKeyLog(label) {
  keyHistory.push(label);
  if (keyHistory.length > 10) keyHistory.shift();
}

function applyTextTable(text, fileName = null) {
  tsvTextarea.value = text;
  const count = engine.loadTsv(text);
  ruleCountBadge.textContent = `로드된 규칙: ${count}개`;
  bufferStr = "";
  if (mobileInput) mobileInput.value = "";
  renderEditor();
  if (fileName) {
    currentFileName = fileName;
    loadedFileName.textContent = `불러온 파일: ${fileName}`;
    loadedFileName.classList.remove('hidden');
    showToast(`'${fileName}' 적용 완료 (${count}개 규칙)`);
  } else {
    showToast(`테이블 적용 완료 (${count}개 규칙)`);
  }
}

function readUploadedFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => applyTextTable(ev.target.result, file.name);
  reader.readAsText(file, 'UTF-8');
}

document.getElementById('openFileBtn').addEventListener('click', () => fileInput.click());
dropZone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
  readUploadedFile(e.target.files[0]);
  fileInput.value = '';
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drop-active');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drop-active'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drop-active');
  readUploadedFile(e.dataTransfer.files[0]);
});

function convertToKatakana() {
  commitMobileDraft(true);
  committedStr = committedStr.replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60)
  );
  pushKeyLog('F7');
  renderEditor();
  showToast('가타카나로 변환되었습니다.');
}

// 1) PC 물리 키보드 전용 (#editorBox)
editorBox.addEventListener('focus', () => {
  commitMobileDraft(false);
  caretEl.classList.remove('hidden');
  renderEditor();
});
editorBox.addEventListener('blur', () => caretEl.classList.add('hidden'));

editorBox.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === 'F7') {
    e.preventDefault();
    convertToKatakana();
    return;
  }
  if (e.key === 'Backspace') {
    e.preventDefault();
    if (bufferStr.length > 0) bufferStr = bufferStr.slice(0, -1);
    else if (committedStr.length > 0) committedStr = committedStr.slice(0, -1);
    pushKeyLog('BS');
    renderEditor();
    return;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (bufferStr) { committedStr += engine.flush(bufferStr); bufferStr = ""; }
    committedStr += "\n";
    pushKeyLog('Enter');
    renderEditor();
    return;
  }
  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    if (bufferStr) { committedStr += engine.flush(bufferStr); bufferStr = ""; }
    committedStr += " ";
    pushKeyLog('Space');
    renderEditor();
    return;
  }

  const ch = mapEventToChar(e, physicalModeToggle.checked);
  if (ch !== null) {
    e.preventDefault();
    const res = engine.feedChar(bufferStr, ch);
    committedStr += res.committed;
    bufferStr = res.buffer;
    pushKeyLog(ch);
    renderEditor();
  }
});

// 2) 모바일 가상 키보드 전용 (#mobileInput)
if (mobileInput) {
  mobileInput.addEventListener('focus', () => caretEl.classList.remove('hidden'));
  mobileInput.addEventListener('blur', () => {
    commitMobileDraft(false);
    caretEl.classList.add('hidden');
    renderEditor();
  });

  mobileInput.addEventListener('keydown', (e) => {
    if (e.key === 'F7') {
      e.preventDefault();
      convertToKatakana();
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      commitMobileDraft(true);
      committedStr += "\n";
      pushKeyLog('Enter');
      renderEditor();
      return;
    }
    if (e.key === 'Backspace' && mobileInput.value.length === 0) {
      e.preventDefault();
      if (bufferStr.length > 0) bufferStr = bufferStr.slice(0, -1);
      else if (committedStr.length > 0) committedStr = committedStr.slice(0, -1);
      pushKeyLog('BS');
      renderEditor();
    }
  });

  mobileInput.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'deleteContentBackward' && mobileInput.value.length === 0) {
      e.preventDefault();
      if (bufferStr.length > 0) bufferStr = bufferStr.slice(0, -1);
      else if (committedStr.length > 0) committedStr = committedStr.slice(0, -1);
      pushKeyLog('BS');
      renderEditor();
    }
  });

  mobileInput.addEventListener('input', (e) => {
    const val = mobileInput.value;
    if (e.data) pushKeyLog(e.data);
    if (val.endsWith(' ') || !e.isComposing) {
      commitMobileDraft(false);
    }
    renderEditor();
  });

  mobileInput.addEventListener('compositionend', () => {
    if (mobileInput.value) {
      commitMobileDraft(false);
      renderEditor();
    }
  });
}

document.getElementById('katakanaBtn').addEventListener('click', () => {
  convertToKatakana();
  editorBox.focus();
});
document.getElementById('clearBtn').addEventListener('click', () => {
  committedStr = ""; bufferStr = ""; keyHistory = [];
  if (mobileInput) mobileInput.value = "";
  renderEditor();
  editorBox.focus();
});
document.getElementById('copyOutputBtn').addEventListener('click', () => {
  commitMobileDraft(true);
  renderEditor();
  if (!committedStr) return showToast('복사할 내용이 없습니다.');
  navigator.clipboard.writeText(committedStr).then(() => showToast('결과가 복사되었습니다.'));
});
document.getElementById('applyTableBtn').addEventListener('click', () => {
  applyTextTable(tsvTextarea.value);
});
document.getElementById('downloadTsvBtn').addEventListener('click', () => {
  const blob = new Blob([tsvTextarea.value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = currentFileName;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`'${currentFileName}' 다운로드 시작`);
});

window.addEventListener('DOMContentLoaded', () => {
  fetch('./google_ime_dubeolsik_jp.txt')
    .then(res => { if (!res.ok) throw new Error(); return res.text(); })
    .then(text => applyTextTable(text, 'google_ime_dubeolsik_jp.txt'))
    .catch(() => renderEditor());
});
