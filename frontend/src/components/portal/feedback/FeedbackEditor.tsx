import { useMemo, useRef, useState } from "react";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { useMutation } from "@apollo/client/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { UPLOAD_FEEDBACK_FILE } from "@/lib/graphql/courseFeedback";
import { cn } from "@/lib/utils";

const MAX_IMAGE_MB = 8;

interface FeedbackEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /** Visible height of the writing area. */
  minHeight?: number;
  className?: string;
}

/**
 * Rich-text editor with a toolbar for feedback and replies: headings, bold/italic/underline,
 * lists, colours, links, quotes, code, images (uploaded, not embedded as base64) and videos
 * (paste a YouTube or Vimeo link into the video button).
 */
export function FeedbackEditor({ value, onChange, placeholder, minHeight = 130, className }: FeedbackEditorProps) {
  const quillRef = useRef<ReactQuill>(null);
  const [uploading, setUploading] = useState(false);
  const [upload] = useMutation<any>(UPLOAD_FEEDBACK_FILE);

  const modules = useMemo(
    () => ({
      toolbar: {
        container: [
          [{ header: [1, 2, 3, false] }],
          ["bold", "italic", "underline", "strike"],
          [{ list: "ordered" }, { list: "bullet" }],
          [{ color: [] }, { background: [] }],
          [{ align: [] }],
          ["link", "image", "video"],
          ["blockquote", "code-block"],
          ["clean"],
        ],
        handlers: {
          // Upload the picked image and embed its URL instead of a huge base64 string.
          image: () => {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            input.onchange = async () => {
              const file = input.files?.[0];
              if (!file) return;
              if (!file.type.startsWith("image/")) return toast.error("Please choose an image file");
              if (file.size > MAX_IMAGE_MB * 1024 * 1024) return toast.error(`Image is larger than ${MAX_IMAGE_MB}MB`);
              setUploading(true);
              try {
                const { data } = await upload({ variables: { file, folder: "course-feedback", resourceType: "image" } });
                const url = data?.singleUpload?.url;
                if (!url) throw new Error("Upload failed");
                const quill = quillRef.current?.getEditor();
                const at = quill?.getSelection(true)?.index ?? quill?.getLength() ?? 0;
                quill?.insertEmbed(at, "image", url, "user");
                quill?.setSelection(at + 1, 0);
              } catch (e: any) {
                toast.error(e?.message || "Could not upload the image");
              } finally {
                setUploading(false);
              }
            };
            input.click();
          },
        },
      },
    }),
    [upload]
  );

  return (
    <div className={cn("feedback-editor rounded-xl border border-border/50 bg-background overflow-hidden focus-within:ring-1 focus-within:ring-accent/50 relative", className)}>
      <style>{`
        .feedback-editor .ql-toolbar.ql-snow { border: 0; border-bottom: 1px solid hsl(var(--border) / .4); background: hsl(var(--muted) / .15); padding: 6px 8px; }
        .feedback-editor .ql-container.ql-snow { border: 0; font-family: inherit; font-size: .9rem; }
        .feedback-editor .ql-editor { min-height: ${minHeight}px; max-height: 360px; overflow-y: auto; padding: 12px 14px; line-height: 1.6; }
        .feedback-editor .ql-editor img { max-width: 100%; border-radius: 8px; }
        .feedback-editor .ql-editor.ql-blank::before { color: hsl(var(--muted-foreground) / .6); font-style: normal; }
        .feedback-editor .ql-snow .ql-stroke { stroke: currentColor; opacity: .75; }
        .feedback-editor .ql-snow .ql-fill { fill: currentColor; opacity: .75; }
        .feedback-editor .ql-snow .ql-picker { color: currentColor; }
        .feedback-editor .ql-snow .ql-picker-options { background: hsl(var(--popover)); color: hsl(var(--popover-foreground)); border-color: hsl(var(--border)); }
        .feedback-editor .ql-tooltip { background: hsl(var(--popover)); color: hsl(var(--popover-foreground)); border-color: hsl(var(--border)); z-index: 60; }
      `}</style>
      <ReactQuill
        ref={quillRef}
        theme="snow"
        value={value}
        onChange={onChange}
        modules={modules}
        placeholder={placeholder}
      />
      {uploading && (
        <div className="absolute inset-0 bg-background/60 flex items-center justify-center gap-2 text-xs font-bold">
          <Loader2 className="w-4 h-4 animate-spin" /> Uploading image…
        </div>
      )}
    </div>
  );
}

/** True when the editor holds no text and no media (Quill leaves "<p><br></p>" behind when cleared). */
export function isEditorEmpty(html: string): boolean {
  if (!html) return true;
  if (/<(img|iframe)\b/i.test(html)) return false;
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().length === 0;
}
