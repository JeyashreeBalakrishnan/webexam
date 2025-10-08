import React, { useState } from "react";
import axios from "axios";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  const handle = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/login`, { email, password });
      const token = res.data.access_token;
      localStorage.setItem("token", token);
      localStorage.setItem("role", res.data.role);
      onLogin(res.data.role);
    } catch (e) {
      setErr("Invalid credentials or server error");
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white p-6 rounded shadow">
      <h2 className="text-xl mb-4">Login</h2>
      <form onSubmit={handle}>
        <input className="w-full p-2 mb-3 border rounded" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required />
        <input type="password" className="w-full p-2 mb-3 border rounded" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required />
        <button className="w-full py-2 bg-blue-600 text-white rounded">Login</button>
      </form>
      {err && <p className="text-red-600 mt-3">{err}</p>}
      <p className="mt-3 text-sm text-gray-600">Teacher: teacher@test.com / 1234</p>
      <p className="text-sm text-gray-600">Student: student@test.com / 1234</p>
    </div>
  );
}
