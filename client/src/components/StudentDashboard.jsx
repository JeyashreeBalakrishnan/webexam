import React, { useEffect, useState } from "react";
import axios from "axios";
import ExamPage from "./ExamPage";

export default function StudentDashboard(){
  const [exams, setExams] = useState([]);
  const [activeExam, setActiveExam] = useState(null);
  const token = localStorage.getItem("token");

  useEffect(()=> {
    if(!token) return;
    axios.get(`${import.meta.env.VITE_API_URL}/exams`, { headers: { Authorization: `Bearer ${token}` }})
      .then(res=> setExams(res.data))
      .catch(err => console.error(err));
  }, []);

  if(activeExam) return <ExamPage exam={activeExam} onFinish={()=>{ setActiveExam(null); /* refresh list */ axios.get(`${import.meta.env.VITE_API_URL}/exams`, { headers:{ Authorization:`Bearer ${token}`}}).then(r=>setExams(r.data)); }} />;

  return (
    <div className="bg-white p-6 rounded shadow">
      <h3 className="text-lg font-semibold mb-3">Available Exams</h3>
      <ul>
        {exams.map(ex=>(
          <li key={ex.id} className="mb-3 border-b pb-2">
            <div className="flex justify-between items-center">
              <div>
                <strong>{ex.title}</strong>
                <div className="text-sm text-gray-600">{ex.start} → {ex.end}</div>
              </div>
              <div>
                <button className="px-3 py-1 bg-blue-600 text-white rounded" onClick={()=>setActiveExam(ex)}>Start</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
