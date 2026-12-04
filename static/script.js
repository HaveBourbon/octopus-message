const API = '';

let myName = localStorage.getItem('octo_myName') || '';
let accessCode = localStorage.getItem('octo_accessCode') || '';
let lastId = 0;
let pollTimer = null;

const loginScreen = document.getElementById('loginScreen');
const app = document.getElementById('app');
const codeInput = document.getElementById('codeInput');
const nameInput = document.getElementById('nameInput');
const loginBtn = document.getElementById('loginBtn');
const loginError = document.getElementById('loginError');
const chatEl = document.getElementById('chat');
const inputEl = document.getElementById('input');
const sendBtn = document.getElementById('sendBtn');
const themeBtn = document.getElementById('themeBtn');
const themePanel = document.getElementById('themePanel');
const logoutBtn = document.getElementById('logoutBtn');

function tryLogin() {
  const code = codeInput.value.trim();
  const name = nameInput.value.trim();
  if (!code || !name) {
    loginError.textContent = 'Заполни оба поля';
    return;
  }
  fetch(`${API}/api/messages?after=0`)
    .then(r => r.json())
    .then(() => {
      localStorage.setItem('octo_myName', name);
      localStorage.setItem('octo_accessCode', code);
      myName = name;
      accessCode = code;
      startApp();
    })
    .catch(() => { loginError.textContent = 'Сервер недоступен'; });
}

loginBtn.addEventListener('click', tryLogin);
codeInput.addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });

function startApp() {
  loginScreen.style.display = 'none';
  app.style.display = 'flex';
  loadMessages();
  startPolling();
  inputEl.focus();
  
  // Запрашиваем разрешение на уведомления
  if ("Notification" in window && Notification.permission !== "granted") {
      Notification.requestPermission();
  }
}

function renderMessage(msg) {
  const isMe = msg.sender === myName;
  const row = document.createElement('div');
  row.className = 'msg-row ' + (isMe ? 'me' : 'them');
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const txt = document.createElement('div');
  txt.textContent = msg.text;
  bubble.appendChild(txt);
  const meta = document.createElement('div');
  meta.className = 'meta';
  const t = new Date(msg.timestamp);
  meta.textContent = t.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  bubble.appendChild(meta);
  row.appendChild(bubble);
  chatEl.appendChild(row);
}

function loadMessages() {
  fetch(`${API}/api/messages?after=${lastId}`)
    .then(r => r.json())
    .then(msgs => {
      msgs.forEach(m => {
        renderMessage(m);
        lastId = Math.max(lastId, m.id);
        
        // Если сообщение не от меня — показываем уведомление и вибрируем
        if (m.sender !== myName) {
            showNotification(m.sender, m.text);
        }
      });
      if (msgs.length > 0) chatEl.scrollTop = chatEl.scrollHeight;
    })
    .catch(err => console.error(err));
}

function showNotification(sender, text) {
    if (!("Notification" in window)) return;
    
    // Вибрация
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);

    if (Notification.permission === "granted") {
        const options = {
            body: text,
            icon: '/static/icon.png',
            vibrate: [200, 100, 200],
            tag: 'octopus-msg'
        };
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then(registration => {
                registration.showNotification(sender, options);
            });
        } else {
            new Notification(sender, options);
        }
    } 
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(loadMessages, 2000);
}

function sendMessage() {
  const text = inputEl.value.trim();
  if (!text) return;
  inputEl.value = '';
  inputEl.style.height = 'auto';
  fetch(`${API}/api/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: myName, text: text, code: accessCode })
  })
  .then(r => r.json())
  .then(data => {
    if (data.error) alert('Ошибка: ' + data.error);
    else loadMessages();
  })
  .catch(() => alert('Не удалось отправить'));
}

sendBtn.addEventListener('click', sendMessage);
inputEl.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
inputEl.addEventListener('input', () => {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 110) + 'px';
});

function applyTheme(theme) {
  document.body.className = theme;
  localStorage.setItem('octo_theme', theme);
}
applyTheme(localStorage.getItem('octo_theme') || 'theme-dark');

themeBtn.addEventListener('click', e => {
  e.stopPropagation();
  themePanel.classList.toggle('open');
});
document.querySelectorAll('.theme-option').forEach(opt => {
  opt.addEventListener('click', () => {
    applyTheme(opt.dataset.theme);
    themePanel.classList.remove('open');
  });
});
document.addEventListener('click', e => {
  if (!themePanel.contains(e.target) && e.target !== themeBtn) themePanel.classList.remove('open');
});

logoutBtn.addEventListener('click', () => {
  if (confirm('Выйти?')) {
    localStorage.removeItem('octo_myName');
    localStorage.removeItem('octo_accessCode');
    if (pollTimer) clearInterval(pollTimer);
    location.reload();
  }
});

if (myName && accessCode) {
  codeInput.value = accessCode;
  nameInput.value = myName;
  startApp();
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/static/sw.js').catch(() => {});
}
