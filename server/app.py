# server/app.py
from flask import Flask, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_cors import CORS
from flask_jwt_extended import (
    JWTManager, create_access_token, jwt_required, get_jwt_identity
)
from datetime import datetime
import pytz
import hashlib
import json
import os
import base64

# ------------- App setup -------------
app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DB_PATH = os.path.join(BASE_DIR, "exam.db")
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///" + DB_PATH
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["JWT_SECRET_KEY"] = "supersecret-change-this"

db = SQLAlchemy(app)
jwt = JWTManager(app)

# ------------- Helpers -------------
def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

def check_password(hash_pw, plain_pw):
    return hash_pw == hashlib.sha256(plain_pw.encode()).hexdigest()

ist = pytz.timezone('Asia/Kolkata')

def parse_datetime(dt_str):
    if not isinstance(dt_str, str):
        raise ValueError("datetime must be a string")
    if dt_str.endswith("Z"):
        dt_str = dt_str[:-1]
    formats = [
        "%d-%m-%Y %H:%M",
        "%d-%m-%Y %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M",
        "%Y-%m-%dT%H:%M:%S"
    ]
    for fmt in formats:
        try:
            dt = datetime.strptime(dt_str, fmt)
            return ist.localize(dt)
        except ValueError:
            continue
    # fallback
    try:
        dt = datetime.fromisoformat(dt_str)
        return ist.localize(dt)
    except Exception:
        raise ValueError(f"Unsupported datetime format: {dt_str}")

# ------------- Models -------------
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=True)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    role = db.Column(db.String(50), nullable=False)

class Exam(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    start_time = db.Column(db.DateTime, nullable=False)
    end_time = db.Column(db.DateTime, nullable=False)
    questions = db.Column(db.Text, nullable=False)  # JSON string

class Submission(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    exam_id = db.Column(db.Integer, nullable=False)
    user_id = db.Column(db.Integer, nullable=False)
    answers = db.Column(db.Text, nullable=False)   # json string
    score = db.Column(db.Integer, nullable=False, default=0)
    total = db.Column(db.Integer, nullable=False, default=0)
    cheating_score = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Activity(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    exam_id = db.Column(db.Integer, nullable=True)
    user_id = db.Column(db.Integer, nullable=True)
    event = db.Column(db.String(200), nullable=False)   # e.g. 'tab-switch','no-face','noise'
    details = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

# ------------- Debug header printer -------------
@app.before_request
def print_headers_for_debug():
    # Helpful while debugging token/header issues — comment out if too verbose
    print("🪶 Incoming headers:", dict(request.headers))

# ---------------- Routes ----------------
@app.route("/api/register", methods=["POST"])
def register():
    data = request.json or {}
    if not data.get("email") or not data.get("password"):
        return jsonify({"msg":"email and password required"}), 400
    if User.query.filter_by(email=data["email"]).first():
        return jsonify({"msg":"User already exists"}), 400
    user = User(
        name=data.get("name"),
        email=data["email"],
        password=hash_password(data["password"]),
        role=data.get("role","student")
    )
    db.session.add(user)
    db.session.commit()
    return jsonify({"msg":"registered"}), 201

@app.route("/api/login", methods=["POST"])
def login():
    data = request.json or {}
    email = data.get("email")
    password = data.get("password")
    if not email or not password:
        return jsonify({"msg":"email and password required"}), 400
    user = User.query.filter_by(email=email).first()
    if not user or not check_password(user.password, password):
        return jsonify({"msg":"Invalid credentials"}), 401
    identity_str = f"{user.id}:{user.role}"
    token = create_access_token(identity=identity_str)
    return jsonify({"access_token": token, "role": user.role, "id": user.id})

@app.route("/api/exams", methods=["POST"])
@jwt_required()
def create_exam():
    user_info = get_jwt_identity()
    uid, role = (user_info.split(":")[0], user_info.split(":")[1]) if ":" in user_info else (None, None)
    if role != "teacher":
        return jsonify({"msg":"Only teachers can create exams"}), 403
    data = request.json or {}
    for k in ("title","start","end","questions"):
        if k not in data:
            return jsonify({"msg": f"missing field {k}"}), 400
    try:
        start_time = parse_datetime(data["start"])
        end_time = parse_datetime(data["end"])
    except Exception as e:
        return jsonify({"msg": f"invalid time format: {str(e)}"}), 400

    try:
        qs = data["questions"]
        if isinstance(qs, str):
            qs = json.loads(qs)
        if not isinstance(qs, list):
            raise ValueError("questions must be an array")
    except Exception as e:
        return jsonify({"msg": f"Invalid questions format: {str(e)}"}), 400

    ex = Exam(
        title=data["title"],
        start_time=start_time,
        end_time=end_time,
        questions=json.dumps(qs)
    )
    db.session.add(ex)
    db.session.commit()
    return jsonify({"msg":"Exam created","id":ex.id}), 201

@app.route("/api/exams", methods=["GET"])
@jwt_required()
def get_exams():
    # Any logged-in user can view list of exams
    exams = Exam.query.all()
    out = []
    for e in exams:
        out.append({
            "id": e.id,
            "title": e.title,
            "start": e.start_time.strftime("%d-%m-%Y %H:%M"),
            "end": e.end_time.strftime("%d-%m-%Y %H:%M"),
            "questions": json.loads(e.questions)
        })
    return jsonify(out)

@app.route("/api/exams/<int:exam_id>", methods=["GET"])
@jwt_required()
def get_exam(exam_id):
    e = Exam.query.get_or_404(exam_id)
    return jsonify({
        "id": e.id,
        "title": e.title,
        "start": e.start_time.strftime("%d-%m-%Y %H:%M"),
        "end": e.end_time.strftime("%d-%m-%Y %H:%M"),
        "questions": json.loads(e.questions)
    })

@app.route("/api/submit", methods=["POST"])
@jwt_required()
def submit_exam():
    user_info = get_jwt_identity()
    uid = int(user_info.split(":")[0])
    data = request.json or {}
    if not data.get("exam_id") or not data.get("answers"):
        return jsonify({"msg":"exam_id and answers required"}), 400
    ex = Exam.query.get(data["exam_id"])
    if not ex:
        return jsonify({"msg":"Exam not found"}), 404
    correct_questions = json.loads(ex.questions)
    answers = data["answers"]  # expected dict { question_id: chosen }
    total = len(correct_questions)
    score = 0
    for q in correct_questions:
        qid = q.get("id") or q.get("qid") or q.get("q")
        correct = q.get("answer")
        given = answers.get(qid)
        if given is not None and correct is not None and str(given).strip() == str(correct).strip():
            score += 1

    # compute cheating score from existing activities for this user/exam
    cheating_activities = Activity.query.filter_by(exam_id=data["exam_id"], user_id=uid).filter(
        Activity.event.in_(["no-face", "noise", "tab-switch", "exit-fullscreen"])
    ).count()

    sub = Submission(
        exam_id=data["exam_id"],
        user_id=uid,
        answers=json.dumps(answers),
        score=score,
        total=total,
        cheating_score=cheating_activities
    )
    db.session.add(sub)
    db.session.commit()
    return jsonify({"msg":"submitted","score":score,"total":total,"cheating_score":cheating_activities}), 201

@app.route("/api/activity", methods=["POST"])
@jwt_required()
def record_activity():
    user_info = get_jwt_identity()
    uid = int(user_info.split(":")[0]) if user_info else None
    data = request.json or {}
    event = data.get("event", "unknown")
    details = data.get("details", "")
    exam_id = data.get("exam_id")
    act = Activity(exam_id=exam_id, user_id=uid, event=event, details=json.dumps(details))
    db.session.add(act)
    db.session.commit()
    return jsonify({"msg":"activity recorded"}), 201

# GET activity logs (for teacher to view)
@app.route("/api/activity", methods=["GET"])
@jwt_required()
def get_activity_logs():
    # filters: exam_id, user_id
    exam_id = request.args.get("exam_id", type=int)
    user_id = request.args.get("user_id", type=int)
    q = Activity.query
    if exam_id:
        q = q.filter_by(exam_id=exam_id)
    if user_id:
        q = q.filter_by(user_id=user_id)
    logs = q.order_by(Activity.timestamp.desc()).all()
    out = []
    for l in logs:
        out.append({
            "id": l.id,
            "exam_id": l.exam_id,
            "user_id": l.user_id,
            "event": l.event,
            "details": json.loads(l.details) if l.details else l.details,
            "timestamp": l.timestamp.strftime("%d-%m-%Y %H:%M:%S")
        })
    return jsonify(out)

@app.route("/api/submissions", methods=["GET"])
@jwt_required()
def list_submissions():
    # only teacher should access
    user_info = get_jwt_identity()
    role = user_info.split(":")[1] if ":" in user_info else ""
    if role != "teacher":
        return jsonify({"msg":"Access denied"}), 403
    subs = Submission.query.order_by(Submission.created_at.desc()).all()
    out = []
    for s in subs:
        user = User.query.get(s.user_id)
        exam = Exam.query.get(s.exam_id)
        out.append({
            "id": s.id,
            "student_id": s.user_id,
            "student_email": user.email if user else None,
            "student_name": user.name if user else None,
            "exam_id": s.exam_id,
            "exam_title": exam.title if exam else None,
            "score": s.score,
            "total": s.total,
            "cheating_score": s.cheating_score,
            "submitted_at": s.created_at.strftime("%d-%m-%Y %H:%M:%S")
        })
    return jsonify(out)

@app.route("/api/snapshot", methods=["POST"])
@jwt_required()
def upload_snapshot():
    user_info = get_jwt_identity()
    uid = int(user_info.split(":")[0]) if user_info else None
    data = request.json or {}
    img_b64 = data.get("image")
    exam_id = data.get("exam_id")
    if not img_b64:
        return jsonify({"msg":"no image"}), 400
    outdir = os.path.join(BASE_DIR, "snapshots")
    os.makedirs(outdir, exist_ok=True)
    # data URL may be "data:image/jpeg;base64,...."
    header, encoded = (img_b64.split(",", 1) + [""])[:2]
    try:
        imgdata = base64.b64decode(encoded)
    except Exception:
        return jsonify({"msg":"invalid image data"}), 400
    fname = f"snapshot_{uid}_{int(datetime.utcnow().timestamp())}.jpg"
    fpath = os.path.join(outdir, fname)
    with open(fpath, "wb") as f:
        f.write(imgdata)
    act = Activity(exam_id=exam_id, user_id=uid, event="snapshot", details=json.dumps({"path": fpath}))
    db.session.add(act)
    db.session.commit()
    return jsonify({"msg":"snapshot saved","path":fpath}), 201

# ---------- Init ----------
if __name__ == "__main__":
    with app.app_context():
        # remove old DB if you changed models (MANUAL step if needed)
        db.create_all()
        # seed demo users
        if not User.query.filter_by(email="teacher@test.com").first():
            db.session.add(User(email="teacher@test.com", password=hash_password("1234"), role="teacher", name="Teacher"))
        if not User.query.filter_by(email="student@test.com").first():
            db.session.add(User(email="student@test.com", password=hash_password("1234"), role="student", name="Student"))
        db.session.commit()
    app.run(host="0.0.0.0", port=5000, debug=True)
