import React, { useEffect, useState } from "react";
import axios from "axios";

export default function Results({ onClose }){
  const token = localStorage.getItem("token");
  const [subs, setSubs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(()=>{ fetchSubmissions(); }, []);

  async function fetchSubmissions(){
    const res = await axios.get(`${import.meta.env.VITE_API_URL}/submissions`, { headers: { Authorization: `Bearer ${token}` }});
    setSubs(res.data);
  }

  async function viewLogs(sub){
    setSelected(sub);
    const res = await axios.get(`${import.meta.env.VITE_API_URL}/activity?exam_id=${sub.exam_id}&user_id=${sub.student_id}`, { headers: { Authorization: `Bearer ${token}` }});
    setLogs(res.data);
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-start p-8">
      <div className="bg-white w-full max-w-4xl rounded p-6 overflow-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Submissions & Cheating Logs</h3>
          <div>
            <button className="px-3 py-1 bg-gray-200 rounded mr-2" onClick={onClose}>Close</button>
          </div>
        </div>

        <table className="w-full text-left mb-4">
          <thead><tr><th>Student</th><th>Exam</th><th>Score</th><th>Cheating</th><th>Actions</th></tr></thead>
          <tbody>
            {subs.map(s=>(
              <tr key={s.id} className="border-t">
                <td className="py-2">{s.student_email} {s.student_name ? `(${s.student_name})`: ""}</td>
                <td>{s.exam_title}</td>
                <td>{s.score}/{s.total}</td>
                <td>{s.cheating_score}</td>
                <td><button className="px-2 py-1 bg-blue-600 text-white rounded" onClick={()=>viewLogs(s)}>View Logs</button></td>
              </tr>
            ))}
          </tbody>
        </table>

        {selected && (
          <div>
            <h4 className="font-semibold mb-2">Logs for {selected.student_email} - {selected.exam_title}</h4>
            <table className="w-full text-left">
              <thead><tr><th>Time</th><th>Event</th><th>Details</th></tr></thead>
              <tbody>
                {logs.map(l=>(
                  <tr key={l.id} className="border-t">
                    <td className="py-2">{l.timestamp}</td>
                    <td>{l.event}</td>
                    <td><pre className="whitespace-pre-wrap">{JSON.stringify(l.details)}</pre></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}