import { formatAmsterdamDateTime } from "@/lib/format";
import type { ProposalVoteComment } from "@/lib/types";

export function ProposalCommentList({
  comments,
}: {
  comments: ProposalVoteComment[];
}) {
  if (comments.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="rounded-xl border bg-background/60 px-3 py-2 text-sm"
        >
          <p className="font-medium">
            {comment.author_name || "Unitlid"}
            {comment.created_at
              ? ` · ${formatAmsterdamDateTime(comment.created_at)} (Amsterdamse tijd)`
              : ""}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
            {comment.body}
          </p>
        </li>
      ))}
    </ul>
  );
}
