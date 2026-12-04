from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
import sqlite3
import os
from datetime import datetime

app = Flask(__name__)
CORS(app)

DB_PATH = os.path.join(os.path.dirname(__file__), 'octopus.db')
ACCESS_CODE = "octopus2024"  # поменяй на свой код

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender TEXT NOT NULL,
            text TEXT NOT NULL,
            timestamp TEXT NOT NULL
        )
    ''')
    conn.commit()
    conn.close()

init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/messages', methods=['GET'])
def get_messages():
    last_id = request.args.get('after', 0, type=int)
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('SELECT id, sender, text, timestamp FROM messages WHERE id > ? ORDER BY id', (last_id,))
    rows = c.fetchall()
    conn.close()
    return jsonify([{'id': r[0], 'sender': r[1], 'text': r[2], 'timestamp': r[3]} for r in rows])

@app.route('/api/messages', methods=['POST'])
def send_message():
    data = request.get_json()
    if data.get('code') != ACCESS_CODE:
        return jsonify({'error': 'Неверный код доступа'}), 403
    sender = data.get('sender', 'unknown')
    text = data.get('text', '').strip()
    if not text:
        return jsonify({'error': 'Пустое сообщение'}), 400
    if len(text) > 2000:
        return jsonify({'error': 'Слишком длинное сообщение'}), 400
    timestamp = datetime.now().isoformat()
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('INSERT INTO messages (sender, text, timestamp) VALUES (?, ?, ?)', (sender, text, timestamp))
    conn.commit()
    msg_id = c.lastrowid
    conn.close()
    return jsonify({'id': msg_id, 'ok': True})

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)