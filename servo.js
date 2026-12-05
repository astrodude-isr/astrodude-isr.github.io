const servo = document.querySelector('#servo');
const launcher = servo.querySelector('.servo-launch');
const panel = servo.querySelector('.servo-panel');
const close = servo.querySelector('.servo-close');
const log = servo.querySelector('.servo-log');
const status = servo.querySelector('.servo-status');
const form = servo.querySelector('form');
const input = form.querySelector('input');
const send = form.querySelector('button');
const endpoint = servo.dataset.endpoint;
let history = [];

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
    mascot.src = '/servo-mascot.png';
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
}

launcher.addEventListener('click', () => setOpen(panel.hidden));
close.addEventListener('click', () => setOpen(false));
servo.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) setOpen(false);
});
input.disabled = send.disabled = !endpoint;

form.addEventListener('submit', async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message || send.disabled || !endpoint) return;
  send.disabled = true;
  status.textContent = 'SERVO is thinking…';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [...history, { role: 'user', content: message }] }),
      signal: AbortSignal.timeout(23000),
    });
    if (response.status === 429) {
      status.textContent = 'Too many requests. Try again in a minute.';
      return;
    }
    if (!response.ok) throw new Error('Chat request failed');
    const { reply } = await response.json();
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply');
    addMessage('You', message);
    addMessage('SERVO', reply);
    history = [...history, { role: 'user', content: message },
      { role: 'assistant', content: reply.slice(0, 2000) }].slice(-6);
    if (input.value.trim() === message) input.value = '';
    status.textContent = '';
  } catch {
    status.textContent = 'SERVO could not reply. Your message is ready to retry.';
  } finally {
    send.disabled = false;
    if (!panel.hidden && document.activeElement === document.body) input.focus();
  }
});
