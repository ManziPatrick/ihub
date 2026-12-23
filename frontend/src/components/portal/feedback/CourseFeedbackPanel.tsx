import { useState } from "react";
import { useQuery } from "@apollo/client/react";
import { ChevronDown, ChevronRight, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MY_COURSE_FEEDBACK } from "@/lib/graphql/courseFeedback";
import { FeedbackThreadCard } from "./FeedbackThreadCard";

/**
 * Student view: feedback from the course team, shown at the top of the course page.
 * Open messages are shown as cards the student can close (X) or reply to; closed ones
 * stay available under "Closed feedback".
 */
export function CourseFeedbackPanel({ courseId }: { courseId: string }) {
  const [showClosed, setShowClosed] = useState(false);
  const { data, refetch } = useQuery(MY_COURSE_FEEDBACK, {
    variables: { courseId, includeDismissed: true },
    skip: !courseId,
    fetchPolicy: "cache-and-network",
    pollInterval: 60000, // pick up new messages and replies without a page reload
  });

  const all: any[] = (data as any)?.myCourseFeedback || [];
  const open = all.filter((f) => !f.dismissed);
  const closed = all.filter((f) => f.dismissed);
  if (all.length === 0) return null;

  return (
    <section className="space-y-3" aria-label="Feedback from your trainer">
      {open.length > 0 && (
        <>
          <div className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-accent">
            <MessageSquareText className="w-4 h-4" /> Feedback from your trainer
            <span className="rounded-full bg-accent text-accent-foreground text-[10px] px-2 py-0.5">{open.length}</span>
          </div>
          {open.map((fb) => <FeedbackThreadCard key={fb.id} fb={fb} viewer="student" onChanged={() => refetch()} />)}
        </>
      )}
      {closed.length > 0 && (
        <div>
          <Button variant="ghost" size="sm" className="-ml-2 text-xs text-muted-foreground" onClick={() => setShowClosed((s) => !s)}>
            {showClosed ? <ChevronDown className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 mr-1" />}
            Closed feedback ({closed.length})
          </Button>
          {showClosed && (
            <div className="space-y-3 mt-2">
              {closed.map((fb) => <FeedbackThreadCard key={fb.id} fb={fb} viewer="student" onChanged={() => refetch()} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
