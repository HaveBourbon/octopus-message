const API = '';
let currentUser = null;
let currentChat = null;
let lastMsgId = 0;
let pollTimer = null;

const authScreen = document.getElementById('authScreen');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const authError = document.getElementById('authError');

const randomNames = ["Космический Осьминог", "Тайный Ниндзя", "Сонный Пингвин", "Веселый Кактус"];

function toggleAuth() {
    loginForm.style.display = loginForm.style.display === 'none' ? 'block' : 'none';
    registerForm.style.display = registerForm.style.display === 'none' ? 'block' : 'none';
    authError.textContent = '';
    if (registerForm.style.display === 'block') {
        document.getElementById('regDisplayName').value = randomNames[Math.floor(Math.random() * randomNames.length)];
    }
}

document.getElementById('btnLogin').addEventListener('click', () => {
    const username = document.getElementById('loginUsername').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    fetch(`${API}/api/login`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password})
    }).then(r => r.json()).then(data => {
        if (data.error) { authError.textContent = data.error; return; }
        loginUser({ username, display_name: data.display_name, avatar_url: data.avatar_url, nickname_color: data.nickname_color, is_admin: data.is_admin });
    });
});

document.getElementById('btnRegister').addEventListener('click', () => {
    const display_name = document.getElementById('regDisplayName').value.trim();
    const username = document.getElementById('regUsername').value.trim().toLowerCase();
    const password = document.getElementById('regPassword').value;
    fetch(`${API}/api/register`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username, password, display_name})
    }).then(r => r.json()).then(data => {
        if (data.error) { authError.textContent = data.error; return; }
        loginUser({ username, display_name, avatar_url: null, nickname_color: '#2aabee', is_admin: false });
    });
});

function loginUser(user) {
    currentUser = user;
    localStorage.setItem('octo_user', JSON.stringify(user));
    authScreen.style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    const myAvatar = document.getElementById('myAvatarSmall');
    if (user.avatar_url) myAvatar.src = user.avatar_url;
    if (user.is_admin) document.getElementById('adminBtn').style.display = 'block';
    loadChats();
}

const savedUser = localStorage.getItem('octo_user');
if (savedUser) {
    loginUser(JSON.parse(savedUser));
} else {
    authScreen.style.display = 'flex';
}

// --- ИСПРАВЛЕННЫЙ ВЫХОД (ПОЛНАЯ ОЧИСТКА) ---
document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.clear();
    window.location.reload();
});

// --- СПИСОК ЧАТОВ И ПОИСК ---
function loadChats() {
    fetch(`${API}/api/users`).then(r => r.json()).then(users => {
        const chatList = document.getElementById('chatList');
        chatList.innerHTML = '';
        
        // 1. Избранное
        const savedDiv = document.createElement('div');
        savedDiv.className = 'chat-item saved-chat';
        savedDiv.innerHTML = `
            <div class="chat-avatar" style="background:#ffd700; color:#000; display:flex; align-items:center; justify-content:center; font-size:20px;">⭐</div>
            <div class="chat-info">
                <h3>Избранное</h3>
                <p>Заметки для себя</p>
            </div>
        `;
        savedDiv.onclick = () => openChat({ username: currentUser.username, display_name: 'Избранное', is_saved: true });
        chatList.appendChild(savedDiv);
        
        // 2. Контейнер для пользователей
        const usersContainer = document.createElement('div');
        usersContainer.id = 'usersContainer';
        
        users.forEach(u => {
            if (u.username === currentUser.username) return;
            const div = document.createElement('div');
            div.className = 'chat-item';
            div.setAttribute('data-username', u.username.toLowerCase());
            div.setAttribute('data-displayname', u.display_name.toLowerCase());
            
            const avatarUrl = u.avatar_url ? u.avatar_url : 'https://via.placeholder.com/45';
            div.innerHTML = `
                <div class="chat-avatar"><img src="${avatarUrl}" alt="avatar"></div>
                <div class="chat-info">
                    <h3 style="color:${u.nickname_color}">${u.display_name}</h3>
                    <p>@${u.username}</p>
                </div>
            `;
            div.onclick = () => openChat(u);
            usersContainer.appendChild(div);
        });
        chatList.appendChild(usersContainer);
        
        // Сбрасываем поле поиска при загрузке
        document.getElementById('searchUser').value = '';
    });
}

// Логика поиска (фильтрация)
document.getElementById('searchUser').addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase().trim();
    const users = document.querySelectorAll('#usersContainer .chat-item');
    
    users.forEach(user => {
        const username = user.getAttribute('data-username');
        const displayname = user.getAttribute('data-displayname');
        if (username.includes(query) || displayname.includes(query)) {
            user.style.display = 'flex';
        } else {
            user.style.display = 'none';
        }
    });
});

// --- ОТКРЫТИЕ ЧАТА ---
function openChat(user) {
    currentChat = user;
    lastMsgId = 0;
    document.getElementById('chatName').textContent = user.display_name;
    document.getElementById('chatName').style.color = user.is_saved ? '#ffd700' : (user.nickname_color || '#2aabee');
    document.getElementById('chatUsername').textContent = user.is_saved ? 'Только вы видите это' : '@' + user.username;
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
    const u1 = currentUser.username;
    const u2 = currentChat.is_saved ? currentUser.username : currentChat.username;

    fetch(`${API}/api/messages?user1=${u1}&user2=${u2}&after=${lastMsgId}`)
        .then(r => r.json()).then(msgs => {
            const chatBox = document.getElementById('chatMessages');
            msgs.forEach(m => {
                if (m.id <= lastMsgId) return;
                lastMsgId = m.id;
                const div = document.createElement('div');
                const isMe = m.sender === currentUser.username;
                div.className = `message ${isMe ? 'me' : 'them'}`;
                
                let content = '';
                if (m.text && m.text.startsWith('[sticker]')) {
                    content += `<img src="${m.text.replace('[sticker]', '')}" style="width:80px;height:80px;object-fit:contain;background:transparent;box-shadow:none;">`;
                } else if (m.text) {
                    content += `<div>${m.text}</div>`;
                }
                if (m.file_url) content += `<img src="${m.file_url}" alt="photo">`;
                
                const time = new Date(m.timestamp).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'});
                div.innerHTML = content + `<span class="msg-time">${time}</span>`;
                chatBox.appendChild(div);
            });
            if (msgs.length > 0) chatBox.scrollTop = chatBox.scrollHeight;
        });
}

// --- ОТПРАВКА ---
document.getElementById('sendBtn').addEventListener('click', () => {
    const text = document.getElementById('messageInput').value.trim();
    if (!text) return;
    const receiver = currentChat.is_saved ? currentUser.username : currentChat.username;
    const formData = new FormData();
    formData.append('sender', currentUser.username);
    formData.append('receiver', receiver);
    formData.append('text', text);
    document.getElementById('messageInput').value = '';
    fetch(`${API}/api/messages`, { method: 'POST', body: formData }).then(() => loadMessages());
});

// --- ФОТО ---
document.getElementById('attachBtn').addEventListener('click', () => document.getElementById('fileInput').click());
document.getElementById('fileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const receiver = currentChat.is_saved ? currentUser.username : currentChat.username;
    const formData = new FormData();
    formData.append('sender', currentUser.username);
    formData.append('receiver', receiver);
    formData.append('file', file);
    fetch(`${API}/api/messages`, { method: 'POST', body: formData }).then(() => {
        e.target.value = ''; loadMessages();
    });
});

// --- ПРОФИЛЬ ---
function openProfile() {
    document.getElementById('profileModal').style.display = 'flex';
    document.getElementById('profileUsername').textContent = '@' + currentUser.username;
    if (currentUser.avatar_url) document.getElementById('myProfileAvatar').src = currentUser.avatar_url;
}
function closeModal(id) { document.getElementById(id).style.display = 'none'; }

document.getElementById('avatarInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('username', currentUser.username);
    formData.append('file', file);

    fetch(`${API}/api/update_profile`, { method: 'POST', body: formData })
        .then(r => r.json()).then(data => {
            if (data.avatar_url) {
                document.getElementById('myProfileAvatar').src = data.avatar_url;
                document.getElementById('myAvatarSmall').src = data.avatar_url;
                currentUser.avatar_url = data.avatar_url;
                localStorage.setItem('octo_user', JSON.stringify(currentUser));
                loadChats();
            }
        });
});

document.getElementById('saveProfileBtn').addEventListener('click', () => {
    const newPass = document.getElementById('newPassword').value;
    const selectedColor = document.querySelector('.color-opt.selected');
    const formData = new FormData();
    formData.append('username', currentUser.username);
    if (newPass) formData.append('password', newPass);
    if (selectedColor) formData.append('nickname_color', selectedColor.dataset.color);

    fetch(`${API}/api/update_profile`, { method: 'POST', body: formData })
        .then(r => r.json()).then(() => {
            alert('Профиль обновлен!');
            if (selectedColor) {
                currentUser.nickname_color = selectedColor.dataset.color;
                localStorage.setItem('octo_user', JSON.stringify(currentUser));
            }
            closeModal('profileModal');
            loadChats();
        });
});

document.querySelectorAll('.color-opt').forEach(opt => {
    opt.addEventListener('click', () => {
        document.querySelectorAll('.color-opt').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
    });
});

// --- АДМИНКА ---
document.getElementById('adminBtn').addEventListener('click', () => {
    document.getElementById('adminModal').style.display = 'flex';
    fetch(`${API}/api/admin/stats?admin=${currentUser.username}`)
        .then(r => r.json()).then(data => {
            document.getElementById('adminTotal').textContent = data.total;
            document.getElementById('adminOnline').textContent = data.online;
        });
});

// --- СТИКЕРЫ ---
document.getElementById('stickerBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('stickersPanel').classList.toggle('open');
});

document.querySelectorAll('.sticker').forEach(sticker => {
    sticker.addEventListener('click', () => {
        const receiver = currentChat.is_saved ? currentUser.username : currentChat.username;
        const formData = new FormData();
        formData.append('sender', currentUser.username);
        formData.append('receiver', receiver);
        formData.append('text', `[sticker]${sticker.src}`);
        document.getElementById('stickersPanel').classList.remove('open');
        fetch(`${API}/api/messages`, { method: 'POST', body: formData }).then(() => loadMessages());
    });
});

// --- ТЕМЫ ---
const themePanel = document.createElement('div');
themePanel.className = 'theme-panel';
themePanel.innerHTML = `
    <div class="theme-option theme-classic-btn" data-theme="theme-classic">🌑 Классика</div>
    <div class="theme-option theme-sakura-btn" data-theme="theme-sakura">🌸 Сакура</div>
    <div class="theme-option theme-malachite-btn" data-theme="theme-malachite">💎 Малахит</div>
    <div class="theme-option theme-obsidian-btn" data-theme="theme-obsidian">🖤 Обсидиан</div>
`;
document.body.appendChild(themePanel);

function applyTheme(theme) { document.body.className = theme; localStorage.setItem('octo_theme', theme); }
applyTheme(localStorage.getItem('octo_theme') || 'theme-classic');

document.getElementById('themeToggleBtn').addEventListener('click', (e) => {
    e.stopPropagation(); themePanel.classList.toggle('open');
});
themePanel.querySelectorAll('.theme-option').forEach(opt => {
    opt.addEventListener('click', () => {
        applyTheme(opt.dataset.theme);
        themePanel.classList.remove('open');
    });
});
document.addEventListener('click', (e) => {
    if (!themePanel.contains(e.target) && e.target.id !== 'themeToggleBtn') themePanel.classList.remove('open');
});
