from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_cors import CORS
import sqlite3
import os
import uuid
from datetime import datetime
from werkzeug.utils import secure_filename

app = Flask(__name__)
CORS(app)

DB_PATH = os.path.join(os.path.dirname(__file__), 'octopus.db')
UPLOAD_FOLDER = os.path.join(os.path.dirname(__file__), 'uploads')

if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
ADMIN_USERNAME = "hivebourbon" # Твой никнейм для админки

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    # Таблица пользователей (добавили аватарку, цвет ника и время онлайна)
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        username TEXT PRIMARY KEY,
        password TEXT NOT NULL,
        display_name TEXT NOT NULL,
        avatar_url TEXT DEFAULT NULL,
        nickname_color TEXT DEFAULT '#2aabee',
        last_seen TEXT DEFAULT NULL
    )''')
    # Таблица сообщений
    c.execute('''CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender TEXT NOT NULL,
        receiver TEXT NOT NULL,
        text TEXT,
        file_url TEXT,
        timestamp TEXT NOT NULL
    )''')
    conn.commit()
    conn.close()

init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/uploads/<filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

# --- АПИ ПОЛЬЗОВАТЕЛЕЙ ---

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username', '').strip().lower()
    password = data.get('password', '')
    display_name = data.get('display_name', '').strip()

    if not username or not password or not display_name:
        return jsonify({'error': 'Заполните все поля'}), 400
    
    if not username.isalnum():
        return jsonify({'error': 'Юзернейм только буквы и цифры'}), 400

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT username FROM users WHERE username = ?', (username,))
    if c.fetchone():
        conn.close()
        return jsonify({'error': 'Этот юзернейм уже занят'}), 400
    
    c.execute('INSERT INTO users (username, password, display_name) VALUES (?, ?, ?)', (username, password, display_name))
    conn.commit()
    conn.close()
    return jsonify({'ok': True, 'display_name': display_name})

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username', '').strip().lower()
    password = data.get('password', '')

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT display_name, avatar_url, nickname_color FROM users WHERE username = ? AND password = ?', (username, password))
    user = c.fetchone()
    
    if user:
        # Обновляем время последнего визита
        c.execute('UPDATE users SET last_seen = ? WHERE username = ?', (datetime.now().isoformat(), username))
        conn.commit()
        conn.close()
        return jsonify({
            'ok': True, 
            'display_name': user[0], 
            'avatar_url': user[1], 
            'nickname_color': user[2],
            'is_admin': username == ADMIN_USERNAME
        })
    
    conn.close()
    return jsonify({'error': 'Неверный юзернейм или пароль'}), 401

@app.route('/api/users', methods=['GET'])
def get_users():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT username, display_name, avatar_url, nickname_color, last_seen FROM users')
    users = []
    for r in c.fetchall():
        users.append({
            'username': r[0], 
            'display_name': r[1], 
            'avatar_url': r[2],
            'nickname_color': r[3],
            'last_seen': r[4]
        })
    conn.close()
    return jsonify(users)

# --- СМЕНА ПАРОЛЯ И АВАТАРКИ ---
@app.route('/api/update_profile', methods=['POST'])
def update_profile():
    username = request.form.get('username')
    new_password = request.form.get('password')
    file_url = None

    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            ext = os.path.splitext(file.filename)[1]
            filename = f"avatar_{uuid.uuid4().hex}{ext}"
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)
            file_url = f"/uploads/{filename}"

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    
    if file_url:
        c.execute('UPDATE users SET avatar_url = ? WHERE username = ?', (file_url, username))
    if new_password:
        c.execute('UPDATE users SET password = ? WHERE username = ?', (new_password, username))
    if request.form.get('nickname_color'):
        c.execute('UPDATE users SET nickname_color = ? WHERE username = ?', (request.form.get('nickname_color'), username))

    conn.commit()
    conn.close()
    return jsonify({'ok': True, 'avatar_url': file_url})

# --- АДМИНКА ---
@app.route('/api/admin/stats', methods=['GET'])
def admin_stats():
    admin_user = request.args.get('admin')
    if admin_user != ADMIN_USERNAME:
        return jsonify({'error': 'Доступ запрещен'}), 403
        
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT COUNT(*) FROM users')
    total_users = c.fetchone()[0]
    
    # Считаем онлайн (были активны последние 5 минут)
    from datetime import timedelta
    five_mins_ago = (datetime.now() - timedelta(minutes=5)).isoformat()
    c.execute('SELECT COUNT(*) FROM users WHERE last_seen > ?', (five_mins_ago,))
    online_users = c.fetchone()[0]
    
    conn.close()
    return jsonify({'total': total_users, 'online': online_users})

# --- СООБЩЕНИЯ ---
@app.route('/api/messages', methods=['GET'])
def get_messages():
    user1 = request.args.get('user1')
    user2 = request.args.get('user2')
    after_id = request.args.get('after', 0, type=int)

    if not user1 or not user2:
        return jsonify({'error': 'Не указаны пользователи'}), 400

    # Обновляем время онлайна для того, кто запрашивает
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('UPDATE users SET last_seen = ? WHERE username = ?', (datetime.now().isoformat(), user1))
    
    c.execute('''SELECT id, sender, receiver, text, file_url, timestamp FROM messages 
                 WHERE ((sender = ? AND receiver = ?) OR (sender = ? AND receiver = ?))
                 AND id > ? ORDER BY id''', (user1, user2, user2, user1, after_id))
    rows = c.fetchall()
    conn.commit()
    conn.close()
    
    return jsonify([{'id': r[0], 'sender': r[1], 'receiver': r[2], 'text': r[3], 'file_url': r[4], 'timestamp': r[5]} for r in rows])

@app.route('/api/messages', methods=['POST'])
def send_message():
    sender = request.form.get('sender')
    receiver = request.form.get('receiver')
    text = request.form.get('text', '')
    file_url = None

    if 'file' in request.files:
        file = request.files['file']
        if file.filename != '':
            ext = os.path.splitext(file.filename)[1]
            filename = f"{uuid.uuid4().hex}{ext}"
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(filepath)
            file_url = f"/uploads/{filename}"

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    timestamp = datetime.now().isoformat()
    c.execute('INSERT INTO messages (sender, receiver, text, file_url, timestamp) VALUES (?, ?, ?, ?, ?)',
              (sender, receiver, text, file_url, timestamp))
    # Обновляем онлайн отправителя
    c.execute('UPDATE users SET last_seen = ? WHERE username = ?', (timestamp, sender))
    conn.commit()
    conn.close()
    return jsonify({'ok': True})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port)
