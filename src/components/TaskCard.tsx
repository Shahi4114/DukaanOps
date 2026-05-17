import { Task } from "@/app/page";


function TaskCard({
  task,
}: {
  task: Task;
}) {
  return (
        <div
          className="flex justify-between bg-[#333337] p-3 rounded-lg"
        >
            <p className="self-start text-white">{task.text}</p>
            
            <p className="self-end text-white/70 text-sm">{new Date(task.createdAt).toLocaleDateString()}
            {" "} • {" "}
            {new Date(task.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' ,
            second: "2-digit", hour12: true })
            }
            </p>
        </div>
     
  

  )
}

export default TaskCard;
