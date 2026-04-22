# 🔐 Tamper-Evident Logging System

## 📌 Description
This project implements a tamper-evident logging system that ensures the integrity of stored logs. Each log entry is linked to the previous one using hash-based chaining. Any modification, deletion, or reordering of logs breaks the chain and can be detected.

The system demonstrates how secure audit logging works in real-world cybersecurity systems.

---

## 🚀 Features
- Add log entries with timestamp and description
- Hash-based chaining of logs
- Detect modification, deletion, and reordering
- Chain verification mechanism
- Simple dashboard for viewing logs

---

## 🛠️ Technologies Used
- Python (Flask)
- HTML, CSS, JavaScript
- JSON (for log storage)
- SHA-based hashing

---

## ⚙️ How It Works
1. Each log is stored as a block
2. Each block contains:
   - index
   - timestamp
   - data
   - previous hash
   - current hash
3. The hash is generated using block data
4. Any change in a block breaks the chain
5. Verification detects inconsistencies

---

## ▶️ How to Run
1. Install Python (3.x)
2. Install Flask:
   ```bash
   pip install flask
3. Run the project:
python app.py
4. Open browser:
http://127.0.0.1:5000


## 📂 Project Structure
Logging System/
│
├── app.py
├── logs.json
|── verification_report.txt
│
├── templates/
│   └── index.html
│
├── static/
│   ├── style.css
│   └── script.js
└── README.md
