"use client";

import { apiFetch } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";
import type { ActionItem } from "@/lib/types";

export function ActionItemsList({ items }: { items: ActionItem[] }) {
  const router = useRouter();

  async function toggle(id: string, done: boolean) {
    try {
      const res = await apiFetch(`/api/action-items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !done }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Mislukt");
        return;
      }
      router.refresh();
    } catch {
      toast.error("Netwerkfout");
    }
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Geen actiepunten.</p>;
  }

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/50 px-3 py-2"
        >
          <input
            type="checkbox"
            className="mt-1 size-4"
            checked={item.done}
            onChange={() => toggle(item.id, item.done)}
            aria-label={item.title}
          />
          <div>
            <p className={`text-sm font-medium ${item.done ? "line-through text-muted-foreground" : ""}`}>
              {item.title}
            </p>
            <p className="text-xs text-muted-foreground">
              {item.owner || "Geen eigenaar"}
              {item.due_date ? ` · deadline ${formatDate(item.due_date)}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
