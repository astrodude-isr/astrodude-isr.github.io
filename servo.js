const servo = document.querySelector('#servo');
const launcher = servo.querySelector('.servo-launch');
const panel = servo.querySelector('.servo-panel');
const close = servo.querySelector('.servo-close');
const log = servo.querySelector('.servo-log');
const status = servo.querySelector('.servo-status');
const form = servo.querySelector('form');
const input = form.querySelector('textarea');
const mode = form.querySelector('select');
const send = form.querySelector('button[type="submit"]');
const remember = form.querySelector('.servo-remember');
const clearMemory = form.querySelector('.servo-clear');
const upload = form.querySelector('.servo-upload');
const attachment = form.querySelector('.servo-attachment');
const memoryKey = 'isr-servo-memory-v1';
const endpoint = servo.dataset.endpoint;
const updateScreen = document.createElement('section');
updateScreen.className = 'servo-reply';
updateScreen.setAttribute('role', 'status');
const updateTitle = document.createElement('strong');
updateTitle.textContent = 'SERVO is updating';
const updateMessage = document.createElement('p');
updateMessage.textContent = 'Your chat will be available again when the update finishes.';
updateScreen.append(updateTitle, updateMessage);
updateScreen.hidden = true;
form.before(updateScreen);
let updating = false;
let history = [];
const mascotUrl = servo.querySelector('.servo-identity img').src;
const configurations = {
  chat: { placeholder: 'Ask SERVO a question…', action: 'Send', pending: 'SERVO is thinking…' },
  image: { placeholder: 'Describe the image you want…', action: 'Create', pending: 'SERVO is creating your image…', type: 'image/jpeg', filename: 'servo-image.jpg' },
  audio: { placeholder: 'Enter the words SERVO should say…', action: 'Create', pending: 'SERVO is generating speech…', type: 'audio/mpeg', filename: 'servo-speech.mp3' },
};

function setOpen(open) {
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  if (!open) return launcher.focus();
  void checkUpdate();
  if (!endpoint) status.textContent = 'AI chat will be available when the server is connected.';
  (input.disabled ? close : input).focus();
}

function showUpdate(active) {
  updating = active;
  updateScreen.hidden = !active;
  form.style.display = active ? 'none' : '';
}

async function checkUpdate() {
  if (!endpoint || panel.hidden || document.hidden) return;
  try {
    const response = await fetch(new URL('/health', new URL(endpoint, location.href)), {
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) showUpdate((await response.json()).updating === true);
  } catch {
    // A connection failure does not indicate scheduled maintenance.
  }
}

void checkUpdate();
setInterval(checkUpdate, 15000);

function addMessage(speaker, message) {
  const entry = document.createElement('p');
  entry.dataset.turn = '';
  const name = document.createElement('strong');
  name.textContent = speaker;
  entry.className = speaker === 'You' ? 'servo-user' : 'servo-reply';
  if (speaker === 'SERVO') {
    const author = document.createElement('span');
    const mascot = document.createElement('img');
    author.className = 'servo-author';
    mascot.src = mascotUrl;
    mascot.alt = '';
    mascot.width = 30;
    mascot.height = 27;
    author.append(mascot, name);
    entry.append(author, message);
  } else {
    entry.append(name, document.createElement('br'), message);
  }
  log.append(entry);
  log.scrollTop = log.scrollHeight;
  return entry;
}

async function readLiveReply(response, append) {
  let reply = '';
  let pending = '';
  let finished = false;
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    pending += chunk;
    const lines = pending.split('\n');
    pending = lines.pop();
    let delta = '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') {
        finished = true;
        break;
      }
      const event = JSON.parse(data);
      if (event.error) throw new Error('Reply stream failed');
      const text = event.choices?.[0]?.delta?.content ?? event.response;
      if (typeof text === 'string') delta += text;
      if (['stop', 'length'].includes(event.choices?.[0]?.finish_reason)) finished = true;
    }
    if (delta) {
      reply += delta;
      append(delta);
    }
    if (finished) break;
  }
  if (!finished || !reply.trim()) throw new Error('Incomplete reply');
  return reply;
}

function addMedia(url, kind, prompt, filename) {
  const output = document.createElement(kind === 'image' ? 'img' : 'audio');
  output.className = 'servo-result';
  output.src = url;
  if (kind === 'image') {
    output.alt = 'Generated image for: ' + prompt;
    output.addEventListener('load', () => { log.scrollTop = log.scrollHeight; }, { once: true });
  } else {
    output.controls = true;
    output.preload = 'metadata';
  }
  const download = document.createElement('a');
  download.href = url;
  download.download = filename;
  download.textContent = kind === 'image' ? 'Download image' : 'Download speech';
  const entry = addMessage('SERVO', output);
  entry.dataset.mediaUrl = url;
  entry.classList.add('servo-media');
  entry.append(download);
  log.scrollTop = log.scrollHeight;
}

function saveMemory() {
  try {
    if (remember.checked) localStorage.setItem(memoryKey, JSON.stringify(history));
    else localStorage.removeItem(memoryKey);
    return true;
  } catch {
    return false;
  }
}

try {
  const saved = JSON.parse(localStorage.getItem(memoryKey));
  if (Array.isArray(saved) && saved.length <= 12 && saved.length % 2 === 0 &&
      saved.every((message, index) => message?.role === (index % 2 ? 'assistant' : 'user') &&
        typeof message.content === 'string' && message.content.length <= (index % 2 ? 3500 : 1500))) {
    remember.checked = true;
    history = saved;
    for (const message of history) addMessage(message.role === 'user' ? 'You' : 'SERVO', message.content);
  }
} catch {
  // A damaged or unavailable store should not stop a new conversation.
}

remember.addEventListener('change', () => {
  if (!saveMemory()) {
    remember.checked = false;
    status.textContent = 'This browser could not update saved memory.';
  } else {
    status.textContent = remember.checked ? 'Recent chat will be saved in this browser.' : 'Saved memory is off.';
  }
});

clearMemory.addEventListener('click', () => {
  history = [];
  for (const entry of log.querySelectorAll('[data-turn]')) {
    if (entry.dataset.mediaUrl) URL.revokeObjectURL(entry.dataset.mediaUrl);
    entry.remove();
  }
  status.textContent = saveMemory() ? 'Chat memory cleared.' : 'Chat cleared here. This browser could not update saved memory.';
});

launcher?.addEventListener('click', () => setOpen(panel.hidden));
close?.addEventListener('click', () => setOpen(false));
servo.addEventListener('keydown', event => {
  if (launcher && event.key === 'Escape' && !panel.hidden) setOpen(false);
});
input.disabled = send.disabled = mode.disabled = !endpoint;
mode.addEventListener('change', () => {
  const settings = configurations[mode.value];
  input.placeholder = settings.placeholder;
  send.textContent = settings.action;
  status.textContent = '';
  attachment.hidden = mode.value !== 'chat';
});
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

async function summarizeStl(file) {
  const bytes = await file.arrayBuffer();
  const view = new DataView(bytes);
  const count = bytes.byteLength >= 84 ? view.getUint32(80, true) : 0;
  const binary = count > 0 && bytes.byteLength === 84 + count * 50;
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  let vertices = 0;
  function addVertex(values) {
    if (!values.every(Number.isFinite)) throw new Error('Invalid STL coordinates');
    values.forEach((value, axis) => {
      minimum[axis] = Math.min(minimum[axis], value);
      maximum[axis] = Math.max(maximum[axis], value);
    });
    vertices++;
  }
  if (binary) {
    for (let offset = 84; offset < bytes.byteLength; offset += 50) {
      for (let vertex = offset + 12; vertex < offset + 48; vertex += 12) {
        addVertex([0, 4, 8].map(axis => view.getFloat32(vertex + axis, true)));
      }
    }
  } else {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!/^\s*solid\b/i.test(text) || !/^\s*endsolid\b/im.test(text)) throw new Error('Invalid ASCII STL');
    const facets = text.matchAll(/^\s*facet\b[\s\S]*?^\s*endfacet\b/gim);
    for (const facet of facets) {
      const points = [...facet[0].matchAll(/^[ \t]*vertex[ \t]+(\S+)[ \t]+(\S+)[ \t]+(\S+)[ \t]*\r?$/gim)];
      if (points.length !== 3) throw new Error('Invalid STL facet');
      for (const point of points) addVertex(point.slice(1).map(Number));
    }
  }
  if (!vertices) throw new Error('Empty STL mesh');
  return JSON.stringify({
    format: binary ? 'binary STL' : 'ASCII STL',
    triangleCount: vertices / 3,
    boundingBox: { minimum, maximum, dimensions: maximum.map((value, axis) => value - minimum[axis]) },
    units: 'Unspecified by STL. Report dimensions in model units unless the user supplies units.',
  });
}

async function prepareImage(file) {
  const maxPayload = 2 * 1024 * 1024;
  if (file.size <= maxPayload) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    for (const maxSide of [1600, 900]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Image resizing is unavailable');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const resized = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      if (resized && resized.size <= maxPayload) return resized;
    }
    throw new Error('Image is too large after resizing');
  } finally {
    bitmap.close();
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (updating) return;
  const kind = mode.value;
  const file = kind === 'chat' ? upload.files[0] : null;
  const message = input.value.trim();
  if ((!message && !file) || send.disabled || !endpoint) return;
  const imageFile = file && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);
  const textFile = file && /\.(txt|md|csv|json)$/i.test(file.name);
  const stlFile = file && /\.stl$/i.test(file.name);
  if (file && (!file.size || (!imageFile && !textFile && !stlFile) ||
      file.size > (textFile ? 128 * 1024 : 64 * 1024 * 1024))) {
    status.textContent = 'Choose an STL or image up to 64 MB, or a text file up to 128 KB.';
    return;
  }
  const settings = configurations[kind];
  const current = { role: 'user', content: message || (imageFile ? 'Describe this image.' : 'Summarize this file.') };
  const request = kind === 'chat' ? { messages: [...history, current], stream: true } : { kind, prompt: message };
  let liveText;
  send.disabled = mode.disabled = true;
  clearMemory.disabled = true;
  upload.disabled = true;
  status.textContent = settings.pending;
  try {
    if (imageFile) {
      let image;
      try {
        image = await prepareImage(file);
      } catch {
        status.textContent = 'This image could not be resized. Try a smaller JPEG, PNG, or WebP.';
        return;
      }
      request.image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(image);
      });
    } else if (stlFile) {
      try {
        request.document = { name: file.name.slice(0, 196) + (file.name.length > 196 ? '.stl' : ''), content: await summarizeStl(file) };
      } catch {
        status.textContent = 'This STL could not be read. Try a valid ASCII or binary STL file.';
        return;
      }
    } else if (textFile) {
      const content = await file.text();
      if (!content.trim() || content.includes('\u0000')) {
        status.textContent = 'Choose a non-empty text file.';
        return;
      }
      request.document = { name: file.name.slice(0, 200), content };
    }
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(kind === 'chat' ? 180000 : 55000),
    });
    if (response.status === 429) {
      status.textContent = 'Too many requests. Try again in a minute.';
      return;
    }
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      if (response.status === 503 && detail.code === 'updating') {
        showUpdate(true);
        status.textContent = '';
        return;
      }
      console.warn('SERVO request unavailable:', kind, response.status, detail.code ?? '');
      throw new Error('Request failed');
    }
    if (kind === 'chat') {
      const userText = file ? current.content + ' (Attached: ' + file.name + ')' : message;
      const streaming = response.headers.get('Content-Type')?.includes('text/event-stream');
      const reply = streaming ? await readLiveReply(response, delta => {
        if (!liveText) {
          addMessage('You', userText);
          liveText = document.createTextNode('');
          addMessage('SERVO', liveText);
          status.textContent = 'SERVO is writing…';
        }
        const follow = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
        liveText.appendData(delta);
        if (follow) log.scrollTop = log.scrollHeight;
      }) : (await response.json()).reply;
      if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply');
      if (!liveText) {
        addMessage('You', userText);
        addMessage('SERVO', reply);
      }
      history = [...history, current, { role: 'assistant', content: reply.slice(0, 3500) }].slice(-12);
      if (file) upload.value = '';
      if (remember.checked && !saveMemory()) {
        remember.checked = false;
        status.textContent = 'This browser could not save the chat.';
        return;
      }
    } else {
      const blob = await response.blob();
      const isPng = kind === 'image' && blob.type === 'image/png';
      if (!blob.size || (!isPng && blob.type !== settings.type)) throw new Error('Invalid media');
      if (kind === 'image') {
        servo.dataset.imageRoute = response.headers.get('X-Servo-Image-Route') ?? '';
        servo.dataset.imageTokenStatus = response.headers.get('X-Servo-Token-Status') ?? '';
        servo.dataset.imageHybridStatus = response.headers.get('X-Servo-Hybrid-Status') ?? '';
      }
      addMessage('You', message);
      addMedia(URL.createObjectURL(blob), kind, message, isPng ? 'servo-image.png' : settings.filename);
    }
    if (input.value.trim() === message) input.value = '';
    status.textContent = '';
  } catch {
    status.textContent = liveText ? 'The reply was interrupted. Your prompt is ready to retry.' :
      'SERVO could not finish. Your prompt is ready to retry.';
  } finally {
    send.disabled = mode.disabled = false;
    clearMemory.disabled = false;
    upload.disabled = false;
    if (!panel.hidden && document.activeElement === document.body) input.focus();
  }
});
