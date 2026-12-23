import { useState } from "react";
import { useMutation } from "@apollo/client/react";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GIVE_COURSE_FEEDBACK } from "@/lib/graphql/courseFeedback";
import { FeedbackEditor, isEditorEmpty } from "./FeedbackEditor";

/** Send one message to every student enrolled in the course (each gets their own private thread). */
export function BroadcastFeedbackDialog({
  courseId, studentCount, open, onOpenChange,
}: { courseId: string; studentCount: number; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [draft, setDraft] = useState("");
  const [give, { loading }] = useMutation(GIVE_COURSE_FEEDBACK);

  const send = async () => {
    if (isEditorEmpty(draft)) return toast.error("Write your message first");
    if (!window.confirm(`Send this message to all ${studentCount} students in this course?`)) return;
    try {
      const { data } = await give({ variables: { courseId, body: draft } });
      toast.success(`Sent to ${(data as any)?.giveCourseFeedback?.sent ?? studentCount} students`);
      setDraft("");
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Could not send the message");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Message everyone in this course</DialogTitle>
          <DialogDescription>
            All {studentCount} students are notified and see this at the top of the course. Replies come back to you privately, one conversation per student.
          </DialogDescription>
        </DialogHeader>
        <FeedbackEditor value={draft} onChange={setDraft} placeholder="Write a message for the whole class…" minHeight={170} />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="gold" onClick={send} disabled={loading || studentCount === 0}>
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />} Send to everyone
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
