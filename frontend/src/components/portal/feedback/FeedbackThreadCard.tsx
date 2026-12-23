import { useState } from "react";
import { useMutation } from "@apollo/client/react";
import { toast } from "sonner";
import { Loader2, MessageSquareReply, Send, X, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { DISMISS_COURSE_FEEDBACK, REPLY_TO_COURSE_FEEDBACK } from "@/lib/graphql/courseFeedback";
import { FeedbackEditor, isEditorEmpty } from "./FeedbackEditor";
import { RichContent } from "./RichContent";

export function Avatar({ user, size = 32 }: { user: any; size?: number }) {
  const name = user?.fullName || user?.username || "?";
  return user?.avatar ? (
    <img src={user.avatar} alt="" style={{ width: size, height: size }} className="rounded-full object-cover border border-border/30 shrink-0" />
  ) : (
    <div style={{ width: size, height: size }} className="rounded-full bg-accent/15 text-accent text-[11px] font-black flex items-center justify-center shrink-0">
      {name[0]?.toUpperCase()}
    </div>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const ROLE_LABEL: Record<string, string> = { trainer: "Trainer", admin: "Admin", super_admin: "Admin", student: "Student" };

interface Props {
  fb: any;
  /** Who is looking: the student who received it, or the course team. */
  viewer: "student" | "staff";
  onChanged: () => void;
}

/** One feedback message with its replies, a reply box and (for students) a close button. */
export function FeedbackThreadCard({ fb, viewer, onChanged }: Props) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [reply, { loading: sending }] = useMutation(REPLY_TO_COURSE_FEEDBACK);
  const [dismiss, { loading: closing }] = useMutation(DISMISS_COURSE_FEEDBACK);

  const send = async () => {
    if (isEditorEmpty(draft)) return toast.error("Write a reply first");
    try {
      await reply({ variables: { feedbackId: fb.id, body: draft } });
      setDraft("");
      setReplying(false);
      onChanged();
    } catch (e: any) {
      toast.error(e?.message || "Could not send your reply");
    }
  };

  const toggleClosed = async (dismissed: boolean) => {
    try {
      await dismiss({ variables: { feedbackId: fb.id, dismissed } });
      onChanged();
    } catch (e: any) {
      toast.error(e?.message || "Could not update this message");
    }
  };

  return (
    <div className={cn("rounded-2xl border p-4 space-y-3", fb.dismissed ? "border-border/30 bg-muted/10" : "border-accent/30 bg-accent/5")}>
      <div className="flex items-start gap-3">
        <Avatar user={fb.author} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-bold">{fb.author.fullName || fb.author.username}</span>
            <Badge variant="outline" className="text-[9px] uppercase">{ROLE_LABEL[fb.author.role] || fb.author.role}</Badge>
            {fb.batchId && viewer === "staff" && (
              <Badge variant="outline" className="text-[9px] gap-1"><Users className="w-3 h-3" /> sent to everyone</Badge>
            )}
            {fb.dismissed && viewer === "staff" && <Badge variant="outline" className="text-[9px]">closed by student</Badge>}
            <span className="text-[11px] text-muted-foreground">{when(fb.createdAt)}</span>
          </div>
          <RichContent html={fb.body} className="mt-2" />
        </div>
        {viewer === "student" && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 shrink-0"
            title={fb.dismissed ? "Show on my course page again" : "Close this message"}
            disabled={closing}
            onClick={() => toggleClosed(!fb.dismissed)}
          >
            {fb.dismissed ? <MessageSquareReply className="w-4 h-4" /> : <X className="w-4 h-4" />}
          </Button>
        )}
      </div>

      {fb.replies.length > 0 && (
        <div className="space-y-3 pl-4 border-l-2 border-border/40 ml-4">
          {fb.replies.map((r: any) => (
            <div key={r.id} className="flex items-start gap-2.5">
              <Avatar user={r.author} size={26} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className="text-xs font-bold">{r.author.fullName || r.author.username}</span>
                  <Badge variant="outline" className="text-[8px] uppercase">{r.authorRole === "student" ? "Student" : ROLE_LABEL[r.author.role] || "Trainer"}</Badge>
                  <span className="text-[10px] text-muted-foreground">{when(r.createdAt)}</span>
                </div>
                <RichContent html={r.body} className="mt-1 text-[0.85rem]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {replying ? (
        <div className="space-y-2 ml-4">
          <FeedbackEditor value={draft} onChange={setDraft} placeholder="Write your reply…" minHeight={90} />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" onClick={() => { setReplying(false); setDraft(""); }}>Cancel</Button>
            <Button variant="gold" size="sm" onClick={send} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />} Send reply
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="ml-4 h-8 text-xs" onClick={() => setReplying(true)}>
          <MessageSquareReply className="w-3.5 h-3.5 mr-1.5" /> Reply
        </Button>
      )}
    </div>
  );
}
