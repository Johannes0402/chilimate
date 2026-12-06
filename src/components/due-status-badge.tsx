import { Badge } from "@/components/ui/badge";
import type { DueStatus } from "@/lib/types";

export function DueStatusBadge({ status }: { status: DueStatus["status"] }) {
  if (status === "betaald") {
    return (
      <Badge className="bg-[var(--canopy)] text-white hover:bg-[var(--canopy)]">
        Betaald
      </Badge>
    );
  }
  if (status === "deels") {
    return (
      <Badge className="bg-[#c9844c] text-white hover:bg-[#c9844c]">
        Deels betaald
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-[#b42318]/50 text-[#b42318]">
      Due
    </Badge>
  );
}
