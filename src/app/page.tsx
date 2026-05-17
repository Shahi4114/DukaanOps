"use client";
import { useState } from "react";
import Header from "@/components/Header";
import TaskList from "@/components/TaskList";
import ChatInput from "@/components/ChatInput";

export type Task = {
  id: number;
  text: string;
  completed: boolean;
  createdAt: string;
}

export default function Home() {

  const [task , setTask] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);

  const handleAddTask = () => {
    if(task.trim() === "") return;
    setTasks([...tasks, { id: Date.now(), text: task, completed: false, createdAt: new Date().toISOString() }]);
    setTask("");
  }

  const handleDeleteTask = (id: number) => {
    setTasks(tasks.filter(task => task.id !== id));
  }

  return (
    <main className="h-screen overflow-hidden bg-[#333337]  flex flex-col p-4 text-white">

    <Header />
    <TaskList  
      tasks={tasks}
      handleDeleteTask={handleDeleteTask} 
      />
    <ChatInput 
      task={task} 
      setTask={setTask} 
      handleAddTask={handleAddTask} />

    </main>
  );
}