import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const { data: todos, error } = await supabase
    .from("todos")
    .select("id, name")
    .order("id");

  if (error) {
    console.error(error);
    return (
      <div className="p-6 text-red-600">
        No se pudieron cargar los registros.
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 p-6 font-sans dark:bg-black">
      <div className="w-full max-w-md space-y-4">
        <Input placeholder="Enter text" />
        <ul className="space-y-2">
          {todos?.map((todo) => (
            <li
              key={todo.id}
              className="rounded border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900"
            >
              {todo.id}: {todo.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
