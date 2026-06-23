"use client";
import { useState, useEffect } from "react";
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

  
  const [searchQuery , setSearchQuery] = useState("");
  const [task , setTask] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [latestTaskId , setLatestTaskId] = useState<number>(0);

useEffect(() => {
    const savedTasks = localStorage.getItem("tasks");
    if (savedTasks) {
      setTasks(JSON.parse(savedTasks));
    }
  },[]);

  useEffect(() => {
    console.log("Saves tasks to localStorage...");
    localStorage.setItem("tasks", 
      JSON.stringify(tasks));
  },[tasks])

  const filteredTasks = tasks.filter(task =>
    task.text.toLowerCase().includes(searchQuery.toLowerCase())
  );


  const displayedTasks = 
    searchQuery.trim() === "" 
    ? tasks 
    : filteredTasks;
    
  

  
  const handleAddTask = () => {
    if(task.trim() === "") return;
    const newTaskArray = [...tasks, { id: Date.now(), text: task, completed: false, createdAt: new Date().toISOString() }];
    setTasks(newTaskArray);
    setLatestTaskId(newTaskArray[newTaskArray.length - 1].id);
    setTask("");
  }

  const handleDeleteTask = (id: number) => {
    setTasks(tasks.filter(task => task.id !== id));
  }

  const handleEditTask = (id: number, newText: string) => {
    setTasks(tasks.map(task => task.id === id ? { ...task, text: newText } : task));
  }


  return (
    <main className="h-screen overflow-hidden bg-[#333337]  flex flex-col p-4 text-white">

    <Header 
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      onSearch={handleAddTask}
      />
    <TaskList  
      tasks={displayedTasks}
      handleDeleteTask={handleDeleteTask} 
      handleEditTask={handleEditTask}
      latestTaskId={latestTaskId}
      />
    <ChatInput 
      task={task} 
      setTask={setTask} 
      handleAddTask={handleAddTask} />

    </main>
  );
}