"use client";
import { useState } from "react";

export default function Home() {
  const [task, setTask] = useState("");

  return (
   <main className="min-h-screen bg-[#222227] text-white flex flex-col p-4">

      <h1 className="text-3xl font-bold">

        QuickOps AI

      </h1>

      

        <div className="flex-1 overflow-y-auto p-4">
          messages/tasks
        </div>

        <div className="flex gap-2 p-4 sticky bottom-0 ">

          <input
            type="text"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="Enter task..."
            className="flex-1 p-3 rounded-lg bg-[#333337] border border-white/30 outline-none"
          />

          <button className="bg-white text-black px-4 rounded-4xl font-bold">
            Send
          </button>

        </div>

      


    </main>
  );
}
