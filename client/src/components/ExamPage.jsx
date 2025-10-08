import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import * as faceapi from "face-api.js";

export default function ExamPage({ exam, onFinish }) {
  const token = localStorage.getItem("token");
  const videoRef = useRef(null);
  const [timeLeft, setTimeLeft] = useState((exam.questions?.length || 1) * 60);
  const [answers, setAnswers] = useState({});
  const [warnings, setWarnings] = useState([]);
  const missFaceCountRef = useRef(0);
  const snapshotIntervalRef = useRef(null);
  const faceCheckIntervalRef = useRef(null);
  const tokenHeader = { headers: { Authorization: `Bearer ${token}` } };

  async function logEvent(event, details = {}) {
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/activity`, { event, details, exam_id: exam.id }, tokenHeader);
    } catch (e) { console.error("log error", e); }
  }

  // Fullscreen request
  async function requestFullscreen() {
    try { await document.documentElement.requestFullscreen(); } catch(e) { console.warn(e); }
  }

  useEffect(() => {
    requestFullscreen();
    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    // start camera
    let streamRef;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        streamRef = s;
        videoRef.current.srcObject = s;
        await videoRef.current.play();
      } catch (e) {
        console.error("camera error", e);
        setWarnings(w => [...w, "Camera not available"]);
      }
    })();

    // load face-api models from public/models
    (async () => {
      try {
        await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
      } catch (e) {
        console.warn("face model load failed", e);
      }
    })();

    // periodic snapshot every 10s
    snapshotIntervalRef.current = setInterval(takeSnapshot, 10000);

    // periodic face check every 6s
    faceCheckIntervalRef.current = setInterval(faceCheck, 6000);

    // timer countdown
    const timer = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          clearInterval(timer);
          doSubmit();
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    // mic noise detection (simple)
    let audioCtx, analyser, source;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        source = audioCtx.createMediaStreamSource(s);
        analyser = audioCtx.createScriptProcessor(2048, 1, 1);
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        analyser.onaudioprocess = function (e) {
          const input = e.inputBuffer.getChannelData(0);
          let sum = 0.0;
          for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
          const rms = Math.sqrt(sum / input.length);
          if (rms > 0.12) { // threshold, tune if needed
            setWarnings(w => [...w, "Noise detected"]);
            logEvent("noise", { rms });
            // speak warning
            if (window.speechSynthesis) {
              const ssu = new SpeechSynthesisUtterance("Please be silent. Background noise detected.");
              window.speechSynthesis.cancel();
              window.speechSynthesis.speak(ssu);
            }
          }
        };
      } catch (e) {
        console.warn("mic init failed", e);
      }
    })();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      clearInterval(snapshotIntervalRef.current);
      clearInterval(faceCheckIntervalRef.current);
      if (streamRef) streamRef.getTracks().forEach(t => t.stop());
      if (audioCtx) audioCtx.close();
      clearInterval(timer);
    };
    // eslint-disable-next-line
  }, []);

  function handleVisibility() {
    if (document.visibilityState !== "visible") {
      setWarnings(w => [...w, "Tab switched"]);
      logEvent("tab-switch", { state: document.visibilityState });
    }
  }

  function handleFullscreenChange() {
    if (!document.fullscreenElement) {
      setWarnings(w => [...w, "Exited fullscreen"]);
      logEvent("exit-fullscreen", {});
    }
  }

  async function takeSnapshot() {
    try {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 320;
      canvas.height = video.videoHeight || 240;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.7);
      await axios.post(`${import.meta.env.VITE_API_URL}/snapshot`, { image: data, exam_id: exam.id }, tokenHeader);
    } catch (e) {
      console.error("snapshot error", e);
    }
  }

  async function faceCheck() {
    try {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions());
      if (!detection) {
        missFaceCountRef.current += 1;
        if (missFaceCountRef.current >= 2) { // 2 misses => log and warn
          setWarnings(w => [...w, "No face detected"]);
          logEvent("no-face", { message: "No face detected for multiple checks" });
          // voice
          if (window.speechSynthesis) {
            const ssu = new SpeechSynthesisUtterance("No face detected. Please ensure your face is visible to the camera.");
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(ssu);
          }
        }
      } else {
        missFaceCountRef.current = 0;
      }
    } catch (e) {
      console.error("face check error", e);
    }
  }

  function setAnswer(qid, val) {
    setAnswers(a => ({ ...a, [qid]: val }));
  }

  async function doSubmit() {
    try {
      await axios.post(`${import.meta.env.VITE_API_URL}/submit`, { exam_id: exam.id, answers }, tokenHeader);
      alert("Submitted — you will be redirected to dashboard.");
    } catch (e) {
      alert("Submit failed.");
      console.error(e);
    } finally {
      // exit fullscreen if possible
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
      onFinish();
    }
  }

  return (
    <div className="bg-white p-6 rounded shadow">
      <h2 className="text-xl font-semibold mb-2">{exam.title}</h2>
      <p className="mb-3">Time left: {Math.floor(timeLeft/60)}:{("0" + (timeLeft % 60)).slice(-2)}</p>
      <div className="flex gap-6">
        <div className="flex-1">
          {exam.questions.map((q, idx) => (
            <div key={q.id || idx} className="p-3 border rounded mb-3">
              <p className="font-semibold">{idx+1}. {q.text}</p>
              <div className="mt-2">
                {q.options && q.options.map((op, i) => (
                  <label key={i} className="block">
                    <input type="radio" name={q.id || idx} checked={answers[q.id] === op} onChange={() => setAnswer(q.id, op)} />
                    <span className="ml-2">{op}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div>
            <button className="px-4 py-2 bg-green-600 text-white rounded mr-2" onClick={doSubmit}>Submit Now</button>
          </div>
        </div>

        <div style={{ width: 320 }}>
          <video ref={videoRef} className="bg-black w-full h-64 object-cover rounded mb-2" muted />
          <div className="bg-gray-50 p-2 rounded">
            <h4 className="font-semibold">Warnings</h4>
            <ul className="text-sm text-red-600">
              {warnings.map((w,i) => <li key={i}>• {w}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
