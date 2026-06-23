import TaskCard from "@/components/TaskCard";
import { Task } from "@/app/page";

type TaskListProps = {
  tasks: Task[];
  handleDeleteTask: (id: number) => void;
  handleEditTask: (id: number, newText: string) => void;
  latestTaskId: number;
}

function TaskList({
  tasks,
  handleDeleteTask,
  handleEditTask,
  latestTaskId,
}: TaskListProps) {
  return (
    <div className="flex-1 min-h-0 w-full shadow-2xs 
       max-w-[800px] no-scrollbar overflow-auto mx-auto overflow-y-auto p-4  rounded-lg mt-4">
        
      <div className="space-y-3 w-full">

        

          {tasks.length === 0 ? (
          <div className="text-center text-white/40 mt-12">
            No tasks yet. Start by adding a new task below!
          </div>
        ) : (
          tasks.toReversed().map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          handleDeleteTask={handleDeleteTask}
          handleEditTask={handleEditTask}
          latestTaskId={latestTaskId}
        />
      )))}
       </div>
        
    </div>
  )
}

export default TaskList;

