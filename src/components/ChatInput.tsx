import React, {KeyboardEvent} from 'react'

type ChatInputProps = {
    task: string;
    setTask: React.Dispatch<React.SetStateAction<string>>;
    handleAddTask : () => void;
}

function ChatInput({ 
    task, 
    setTask,
    handleAddTask }: ChatInputProps) 
    {
      const handleKeyDownEvent = ((event: KeyboardEvent<HTMLInputElement> ) => {
          
          if(event.key === "Enter"){
            console.log(event.key);
            handleAddTask();
          }
        });
      
  return (
    <div className="w-full  max-w-[800px] mx-auto flex gap-2 p-4 shrink-0">
        <input
          type="text"
          value={task}
          onKeyDown={handleKeyDownEvent}
          onChange={(e) => setTask(e.target.value)}
          placeholder="Enter task..."
          className="flex-1 shadow-2xs bg-[#222227] w-full p-3 rounded-lg  border border-white/30 outline-none"
        />
        <button 
        onClick={handleAddTask}
        className="bg-white text-black px-4 rounded-full font-bold shrink-0">
          Send
        </button>
      </div>
  )
}

export default ChatInput
