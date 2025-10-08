import React, { useEffect, useState } from "react";
import axios from "axios";
import Results from "./Results";

export default function TeacherDashboard(){
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [questions, setQuestions] = useState("");
  const [exams, setExams] = useState([]);
  const [showResults, setShowResults] = useState(false);

  const token = localStorage.getItem("token");

  useEffect(()=>{
    fetchExams();
    // eslint-disable-next-line
  },[]);

  async function fetchExams(){
    try{
      const res = await axios.get(`${import.meta.env.VITE_API_URL}/exams`, { headers: { Authorization: `Bearer ${token}` } });
      setExams(res.data);
    }catch(e){ console.error(e); }
  }

  const createExam = async ()=>{
    try{
      const parsed = JSON.parse(questions);
      if(!Array.isArray(parsed)) throw new Error("Questions must be an array");
      await axios.post(`${import.meta.env.VITE_API_URL}/exams`, {
        title, start, end, questions: parsed
      }, { headers: { Authorization: `Bearer ${token}` }});
      setTitle(""); setStart(""); setEnd(""); setQuestions("");
      fetchExams();
      alert("Exam created");
    }catch(e){
      alert("Error creating exam: " + (e?.response?.data?.msg || e.message));
    }
  };

  return (
    <div>
      <div className="bg-white p-6 rounded shadow mb-6">
        <h3 className="text-lg font-semibold mb-3">Create Exam</h3>
        <input className="w-full p-2 mb-2 border rounded" placeholder="Title" value={title} onChange={e=>setTitle(e.target.value)} />
        <div className="flex gap-4 mb-2">
          <div>
            <label className="text-sm">Start</label>
            <input type="datetime-local" className="p-2 border rounded" value={start} onChange={e=>setStart(e.target.value)} />
          </div>
          <div>
            <label className="text-sm">End</label>
            <input type="datetime-local" className="p-2 border rounded" value={end} onChange={e=>setEnd(e.target.value)} />
          </div>
        </div>
        <textarea placeholder='Questions JSON e.g. [{"id":"q1","text":"2+2?","options":["3","4"],"answer":"4"}]' value={questions} onChange={e=>setQuestions(e.target.value)} rows={6} className="w-full p-2 border rounded mb-2" />
        <div className="flex gap-2">
          <button className="px-4 py-2 bg-green-600 text-white rounded" onClick={createExam}>Create Exam</button>
          <button className="px-4 py-2 bg-gray-200 rounded" onClick={()=>{setQuestions(""); setTitle("");}}>Reset</button>
          <button className="px-4 py-2 bg-blue-600 text-white rounded" onClick={()=>setShowResults(true)}>View Results</button>
        </div>
      </div>

      <div className="bg-white p-6 rounded shadow">
        <h3 className="text-lg font-semibold mb-3">Exams</h3>
        <table className="w-full text-left">
          <thead><tr><th>ID</th><th>Title</th><th>Start</th><th>End</th></tr></thead>
          <tbody>
            {exams.map(e=>(
              <tr key={e.id} className="border-t">
                <td className="py-2">{e.id}</td>
                <td>{e.title}</td>
                <td>{e.start}</td>
                <td>{e.end}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showResults && <Results onClose={()=>setShowResults(false)} />}
    </div>
  );
}
