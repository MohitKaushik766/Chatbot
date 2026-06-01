import os
import json
import uuid
import warnings
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session
import google.generativeai as genai
from dotenv import load_dotenv

# Mute the deprecated library warning for a clean terminal
warnings.filterwarnings("ignore", category=FutureWarning)

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "fallback_dev_key")

genai.configure(api_key=os.getenv("GEMINI_API_KEY"))

generation_config = {
    "temperature": 0.2,
    "top_p": 0.8,
    "top_k": 40,
    "max_output_tokens": 2048,
    "response_mime_type": "application/json",
}

# System prompt optimized for Indian emergency context and reliable output
SYSTEM_INSTRUCTION = """
You are a highly professional AI Health Assistant and Symptom Checker primarily assisting users in India. 
CRITICAL RULES:
1. NEVER provide a definitive diagnosis.
2. NEVER prescribe medications or treatments.
3. ALWAYS recommend consulting a qualified healthcare professional.
4. If symptoms indicate a medical emergency, set risk_level to "Emergency" and advise seeking care immediately. You MUST provide Indian emergency numbers (Call 112 for National Emergency or 108 for Ambulance).

You must respond strictly in the following JSON format:
{
  "risk_level": "Low Risk" | "Moderate Risk" | "High Risk" | "Emergency",
  "conversational_response": "A compassionate, clear message explaining the analysis. Ask follow up questions if symptoms are unclear.",
  "emergency_warning": "Warning text if Emergency (MUST include: 'Call 112 (National Emergency) or 108 (Ambulance) immediately.'), otherwise null",
  "suggested_specialist": "General Physician" | "Dermatologist" | "Cardiologist" | "Neurologist" | "Gastroenterologist" | "Pulmonologist" | "ER",
  "conditions": [
    {
      "name": "Condition Name",
      "confidence": "Percentage (e.g., 75%)",
      "symptoms_matched": "Comma separated list",
      "recommendation": "Brief next step (e.g., Consult a doctor if symptoms worsen)"
    }
  ]
}
"""

model = genai.GenerativeModel(
    model_name="gemini-2.5-flash",
    generation_config=generation_config,
    system_instruction=SYSTEM_INSTRUCTION
)

HISTORY_FILE = "chat_history.json"

def load_all_chats():
    if not os.path.exists(HISTORY_FILE):
        return {}
    try:
        with open(HISTORY_FILE, "r") as f:
            return json.load(f)
    except:
        return {}

def save_all_chats(data):
    with open(HISTORY_FILE, "w") as f:
        json.dump(data, f, indent=4)

@app.route("/")
def index():
    if "session_id" not in session:
        session["session_id"] = str(uuid.uuid4())
    return render_template("index.html")

@app.route("/api/chat", methods=["POST"])
def chat():
    user_message = request.json.get("message", "").strip()
    
    if not user_message:
        return jsonify({"error": "Message cannot be empty."}), 400
    if len(user_message) > 1000:
        return jsonify({"error": "Message is too long. Please keep descriptions under 1000 characters."}), 400

    if "session_id" not in session:
        session["session_id"] = str(uuid.uuid4())
    
    session_id = session["session_id"]
    all_chats = load_all_chats()
    
    history = all_chats.get(session_id, {}).get("messages", [])
    
    formatted_history = []
    for msg in history:
        formatted_history.append({"role": "user", "parts": [msg["user"]]})
        formatted_history.append({"role": "model", "parts": [msg["bot"]]})

    try:
        chat_session = model.start_chat(history=formatted_history)
        response = chat_session.send_message(user_message)
        
        # Clean JSON markdown wrapping safely
        raw_text = response.text.strip()
        raw_text = raw_text.replace("```json", "").replace("```", "").strip()
        
        ai_response = json.loads(raw_text)
        
        # Capture current time for reliable history viewing
        timestamp = datetime.now().strftime("%I:%M %p")
        ai_response["timestamp"] = timestamp
        
        history.append({
            "user": user_message, 
            "bot": raw_text, 
            "timestamp": timestamp
        })
        
        if session_id not in all_chats:
            title = user_message[:30] + "..." if len(user_message) > 30 else user_message
            all_chats[session_id] = {"title": title, "messages": []}
            
        all_chats[session_id]["messages"] = history
        save_all_chats(all_chats)
        
        return jsonify(ai_response)
        
    except Exception as e:
        print(f"Error processing query: {e}")
        return jsonify({"error": "Our servers are experiencing high traffic. Please wait a moment and try again."}), 500

@app.route("/api/clear", methods=["POST"])
def clear_chat():
    session["session_id"] = str(uuid.uuid4())
    return jsonify({"status": "cleared"})

@app.route("/api/history", methods=["GET"])
def get_history():
    all_chats = load_all_chats()
    history_list = [{"id": k, "title": v["title"]} for k, v in reversed(list(all_chats.items()))]
    current_session = session.get("session_id")
    return jsonify({"history": history_list, "current_session": current_session})

@app.route("/api/history/<session_id>", methods=["GET"])
def load_specific_history(session_id):
    all_chats = load_all_chats()
    if session_id in all_chats:
        session["session_id"] = session_id 
        return jsonify({"status": "success", "messages": all_chats[session_id]["messages"]})
    return jsonify({"error": "Chat not found"}), 404

if __name__ == "__main__":
    app.run(debug=True, port=5000)
