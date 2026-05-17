import TaskCard from "@/components/TaskCard";
import { Task } from "@/app/page";

type TaskListProps = {
  tasks: Task[];
  handleDeleteTask: (id: number) => void;
}

function TaskList({
  tasks,
  handleDeleteTask,
}: TaskListProps) {
  return (
    <div className="flex-1 min-h-0 w-full shadow-2xs bg-[#222227] 
       max-w-[800px] no-scrollbar overflow-auto mx-auto overflow-y-auto p-4  rounded-lg mt-4">
        
      <div className="space-y-3">

          {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
        />
      ))}
   </div>
        
    </div>
  )
}

export default TaskList;

