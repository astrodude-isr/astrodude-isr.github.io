const servo = document.querySelector('#servo');
const launcher = servo.querySelector('.servo-launch');
const panel = servo.querySelector('.servo-panel');
const close = servo.querySelector('.servo-close');
const log = servo.querySelector('.servo-log');
const status = servo.querySelector('.servo-status');
const form = servo.querySelector('form');
const input = form.querySelector('textarea');
const mode = form.querySelector('select');
const send = form.querySelector('button');
const endpoint = servo.dataset.endpoint;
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
  if (!endpoint) status.textContent = 'AI chat will be available when the server is connected.';
  (input.disabled ? close : input).focus();
}

function addMessage(speaker, message) {
  const entry = document.createElement('p');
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
  entry.classList.add('servo-media');
  entry.append(download);
  log.scrollTop = log.scrollHeight;
}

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
});
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message || send.disabled || !endpoint) return;
  const kind = mode.value;
  const settings = configurations[kind];
  const current = { role: 'user', content: message };
  const request = kind === 'chat' ? { messages: [...history, current] } : { kind, prompt: message };
  send.disabled = mode.disabled = true;
  status.textContent = settings.pending;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(55000),
    });
    if (response.status === 429) {
      status.textContent = 'Too many requests. Try again in a minute.';
      return;
    }
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      console.warn('SERVO request unavailable:', kind, response.status, detail.code ?? '');
      throw new Error('Request failed');
    }
    if (kind === 'chat') {
      const { reply } = await response.json();
      if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply');
      addMessage('You', message);
      addMessage('SERVO', reply);
      history = [...history, current, { role: 'assistant', content: reply.slice(0, 3500) }].slice(-12);
    } else {
      const blob = await response.blob();
      const isPng = kind === 'image' && blob.type === 'image/png';
      if (!blob.size || (!isPng && blob.type !== settings.type)) throw new Error('Invalid media');
      addMessage('You', message);
      addMedia(URL.createObjectURL(blob), kind, message, isPng ? 'servo-image.png' : settings.filename);
    }
    if (input.value.trim() === message) input.value = '';
    status.textContent = '';
  } catch {
    status.textContent = 'SERVO could not finish. Your prompt is ready to retry.';
  } finally {
    send.disabled = mode.disabled = false;
    if (!panel.hidden && document.activeElement === document.body) input.focus();
  }
});
