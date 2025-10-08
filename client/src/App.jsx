import React, { useState } from "react";
import Login from "./components/Login";
import TeacherDashboard from "./components/TeacherDashboard";
import StudentDashboard from "./components/StudentDashboard";

export default function App() {
  const [role, setRole] = useState(localStorage.getItem("role") || null);

  const onLogin = (r) => {
    setRole(r);
    localStorage.setItem("role", r);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    window.location.reload();
  };

  return (
    <div className="container mx-auto">
      {!role && <Login onLogin={onLogin} />}
      {role === "teacher" && (
        <>
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-semibold">Teacher Dashboard</h1>
            <div>
              <button className="px-3 py-1 bg-red-500 text-white rounded" onClick={logout}>Logout</button>
            </div>
          </div>
          <TeacherDashboard />
        </>
      )}
      {role === "student" && (
        <>
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-semibold">Student Dashboard</h1>
            <div>
              <button className="px-3 py-1 bg-red-500 text-white rounded" onClick={logout}>Logout</button>
            </div>
          </div>
          <StudentDashboard />
        </>
      )}
    </div>
  );
}

