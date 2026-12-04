const API = '';
let currentUser = null;
let currentChat = null;
let lastMsgId = 0;
let pollTimer = null;

// --- ЭЛЕМЕНТЫ АВТОРИЗАЦИИ ---
const authScreen = document.getElementById('authScreen');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const authError = document.getElementById('authError');

// Массив случайных имен
const randomNames = [
  "Космический Осьминог", "Тайный Ниндзя", "Сонный Пингвин", 
  "Веселый Кактус", "Звездный Странник", "Хитрый Лис", 
  "Морской Волк", "Пушистый Кот", "Умный Филин", 
  "Быстрый Гепард", "Лунный Свет", "Вольный Ветер"
];

function toggleAuth() {
    loginForm.style.display = loginForm.style.display === 'none' ? 'block' : 'none';
    registerForm.style.display = registerForm.style.display === 'none' ? 'block' : 'none';
    authError.textContent = '';

    if (registerForm.style.display === 'block') {
        const randomName = randomNames[Math.floor(Math.random() * randomNames.length)];
        document.getElementById('regDisplayName').value = randomName;
    }
}

// Вход
document.getElementById('btnLogin').addEventListener('click', () => {
    const username = document.getElementById('loginUsername').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    
    fetch(`${API}/api/login`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password})
    }).then(r => r.json()).then(data => {
        if (data.error) { authError.textContent = data.error; return; }
        loginUser({ username, display_name: data.display_name });
    });
});

// Регистрация
document.getElementById('btnRegister').addEventListener('click', () => {
    const display_name = document.getElementById('regDisplayName').value.trim();
    const username = document.getElementById('regUsername').value.trim().toLowerCase();
    const password = document.getElementById('regPassword').value;
    
    fetch(`${API}/api/register`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password, display_name})
    }).then(r => r.json()).then(data => {
        if (data.error) { authError.textContent = data.error; return; }
        loginUser({ username, display_name });
    });
});

function loginUser(user) {
    currentUser = user;
    localStorage.setItem('octo_user', JSON.stringify(user));
    authScreen.style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    loadChats();
}

// Проверка при загрузке (сохранение входа)
const savedUser = localStorage.getItem('octo_user');
if (savedUser) {
    loginUser(JSON.parse(savedUser));
} else {
    authScreen.style.display = 'flex';
}

// Выход
document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('octo_user');
    location.reload();
});

// --- СПИСОК ЧАТОВ ---
function loadChats() {
    fetch(`${API}/api/users`).then(r => r.json()).then(users => {
        const chatList = document.getElementById('chatList');
        chatList.innerHTML = '';
        
        users.forEach(u => {
            if (u.username === currentUser.username) return;
            
            const div = document.createElement('div');
            div.className = 'chat-item';
            div.innerHTML = `
                <div class="chat-avatar">${u.display_name[0].toUpperCase()}</div>
                <div class="chat-info">
                    <h3>${u.display_name}</h3>
                    <p>@${u.username}</p>
                </div>
            `;
            div.onclick = () => openChat(u);
            chatList.appendChild(div);
        });
    });
}

// --- ОТКРЫТИЕ ЧАТА ---
function openChat(user) {
    currentChat = user;
    lastMsgId = 0;
    document.getElementById('chatName').textContent = user.display_name;
    document.getElementById('chatUsername').textContent = '@' + user.username;
    document.getElementById('chatMessages').innerHTML = '';
    document.getElementById('chatScreen').style.display = 'flex';
    document.getElementById('app').style.display = 'none';
    
    loadMessages();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(loadMessages, 2000);
}

document.getElementById('backBtn').addEventListener('click', () => {
    document.getElementById('chatScreen').style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    if (pollTimer) clearInterval(pollTimer);
    loadChats();
});

// --- СООБЩЕНИЯ ---
function loadMessages() {
    if (!currentChat) return;
    fetch(`${API}/api/messages?user1=${currentUser.username}&user2=${currentChat.username}&after=${lastMsgId}`)
        .then(r => r.json()).then(msgs => {
            const chatBox = document.getElementById('chatMessages');
            msgs.forEach(m => {
                if (m.id <= lastMsgId) return;
                lastMsgId = m.id;
                
                const div = document.createElement('div');
                div.className = `message ${m.sender === currentUser.username ? 'me' : 'them'}`;
                
                let content = '';
                if (m.text) content += `<div>${m.text}</div>`;
                if (m.file_url) {
                    // Проверяем, стикер это или обычное фото
                    if (m.file_url.includes('sticker')) {
                        content += `<img src="${m.file_url}" style="width:80px;height:80px;object-fit:contain;background:transparent;box-shadow:none;">`;
                    } else {
                        content += `<img src="${m.file_url}" alt="photo">`;
                    }
                }
                
                const time = new Date(m.timestamp).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'});
                div.innerHTML = content + `<span class="msg-time">${time}</span>`;
                chatBox.appendChild(div);
                
                if (m.sender !== currentUser.username && document.hidden) {
                    showNotification(currentChat.display_name, m.text || 'Новое сообщение');
                }
            });
            if (msgs.length > 0) chatBox.scrollTop = chatBox.scrollHeight;
        });
}

// --- ОТПРАВКА ТЕКСТА ---
document.getElementById('sendBtn').addEventListener('click', () => {
    const text = document.getElementById('messageInput').value.trim();
    if (!text) return;
    
    const formData = new FormData();
    formData.append('sender', currentUser.username);
    formData.append('receiver', currentChat.username);
    formData.append('text', text);
    
    document.getElementById('messageInput').value = '';
    
    fetch(`${API}/api/messages`, { method: 'POST', body: formData })
        .then(() => loadMessages());
});

// --- ОТПРАВКА ФОТО ---
document.getElementById('attachBtn').addEventListener('click', () => {
    document.getElementById('fileInput').click();
});

document.getElementById('fileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append('sender', currentUser.username);
    formData.append('receiver', currentChat.username);
    formData.append('file', file);
    
    fetch(`${API}/api/messages`, { method: 'POST', body: formData })
        .then(() => {
            e.target.value = '';
            loadMessages();
        });
});

// --- СТИКЕРЫ ---
const stickerBtn = document.getElementById('stickerBtn');
const stickersPanel = document.getElementById('stickersPanel');

stickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stickersPanel.classList.toggle('open');
});

// Отправка стикера (как картинки)
document.querySelectorAll('.sticker').forEach(sticker => {
    sticker.addEventListener('click', () => {
        // Отправляем ссылку на стикер как текст с префиксом (сервер сохранит как file_url)
        // Для простоты мы просто отправляем сообщение с текстом, который начинается на [sticker]
        const stickerUrl = sticker.src;
        
        const formData = new FormData();
        formData.append('sender', currentUser.username);
        formData.append('receiver', currentChat.username);
        formData.append('text', `[sticker]${stickerUrl}`);
        
        stickersPanel.classList.remove('open');
        
        fetch(`${API}/api/messages`, { method: 'POST', body: formData })
            .then(() => loadMessages());
    });
});

// --- УВЕДОМЛЕНИЯ ---
function showNotification(title, body) {
    if (Notification.permission === 'granted') {
        if (navigator.vibrate) navigator.vibrate(200);
        new Notification(title, { body: body });
    }
}

// --- ТЕМЫ ---
const themePanel = document.createElement('div');
themePanel.className = 'theme-panel';
themePanel.innerHTML = `
    <div class="theme-option theme-classic-btn" data-theme="theme-classic">🌑 Классика</div>
    <div class="theme-option theme-sakura-btn" data-theme="theme-sakura">🌸 Сакура</div>
    <div class="theme-option theme-malachite-btn" data-theme="theme-malachite">💎 Малахит</div>
`;
document.body.appendChild(themePanel);

function applyTheme(theme) {
    document.body.className = theme;
    localStorage.setItem('octo_theme', theme);
}
applyTheme(localStorage.getItem('octo_theme') || 'theme-classic');

document.getElementById('themeToggleBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    themePanel.classList.toggle('open');
});

themePanel.querySelectorAll('.theme-option').forEach(opt => {
    opt.addEventListener('click', () => {
        applyTheme(opt.dataset.theme);
        themePanel.classList.remove('open');
    });
});

document.addEventListener('click', (e) => {
    if (!themePanel.contains(e.target) && e.target.id !== 'themeToggleBtn') {
        themePanel.classList.remove('open');
    }
});

if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
}
