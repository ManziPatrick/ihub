import { useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { COURSE_FEEDBACK_FOR_STUDENT, GIVE_COURSE_FEEDBACK } from "@/lib/graphql/courseFeedback";
import { FeedbackEditor, isEditorEmpty } from "./FeedbackEditor";
import { FeedbackThreadCard } from "./FeedbackThreadCard";

/** Course-team view of one student: write feedback and follow the conversation (replies included). */
export function StudentFeedbackTab({ courseId, studentId, studentName }: { courseId: string; studentId: string; studentName: string }) {
  const [draft, setDraft] = useState("");
  const { data, loading, refetch } = useQuery(COURSE_FEEDBACK_FOR_STUDENT, {
    variables: { courseId, studentId },
    fetchPolicy: "cache-and-network",
    pollInterval: 60000,
  });
  const [give, { loading: sending }] = useMutation(GIVE_COURSE_FEEDBACK);
  const threads: any[] = (data as any)?.courseFeedbackForStudent || [];

  const send = async () => {
    if (isEditorEmpty(draft)) return toast.error("Write your feedback first");
    try {
      await give({ variables: { courseId, studentId, body: draft } });
      setDraft("");
      toast.success(`Feedback sent to ${studentName}. They were notified.`);
      refetch();
    } catch (e: any) {
      toast.error(e?.message || "Could not send the feedback");
    }
  };

  return (
    <div className="space-y-5">
      <Card className="border-border/30">
        <CardContent className="p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold">Give feedback to {studentName}</h3>
            <p className="text-xs text-muted-foreground">
              They get a notification and see it at the top of this course. Add formatting, images, links, or paste a YouTube/Vimeo link with the video button.
            </p>
          </div>
          <FeedbackEditor value={draft} onChange={setDraft} placeholder="Write your feedback…" minHeight={150} />
          <div className="flex justify-end">
            <Button variant="gold" onClick={send} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />} Send feedback
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && threads.length === 0 ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : threads.length === 0 ? (
        <Card className="border-border/30"><CardContent className="p-8 text-center text-sm text-muted-foreground">No feedback has been sent to this student yet.</CardContent></Card>
      ) : (
        threads.map((fb) => <FeedbackThreadCard key={fb.id} fb={fb} viewer="staff" onChanged={() => refetch()} />)
      )}
    </div>
  );
}
