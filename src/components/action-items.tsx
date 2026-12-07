"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";
import type { ActionItem } from "@/lib/types";

export function ActionItemsList({ items }: { items: ActionItem[] }) {
  const router = useRouter();

  async function toggle(id: string, done: boolean) {
    const result = await apiRequest<{ error?: string }>(`/api/action-items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: !done }),
    });
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    router.refresh();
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
          />
          <div>
            <p className={item.done ? "text-muted-foreground line-through" : ""}>
              {item.title}
            </p>
            <p className="text-xs text-muted-foreground">
              {item.owner || "—"}
              {item.due_date ? ` · ${formatDate(item.due_date)}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
