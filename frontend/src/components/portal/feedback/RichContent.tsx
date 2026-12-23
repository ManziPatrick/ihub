import { useMemo } from "react";
import DOMPurify from "dompurify";
import { cn } from "@/lib/utils";

// Private DOMPurify instance so our iframe rules don't affect the rest of the app.
const purify = DOMPurify(window);
const VIDEO_SRC = /^https:\/\/(www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)/;
purify.addHook("uponSanitizeElement", (node: any, data: any) => {
  if (data.tagName === "iframe" && !VIDEO_SRC.test(node.getAttribute?.("src") || "")) {
    node.parentNode?.removeChild(node);
  }
});
purify.addHook("afterSanitizeAttributes", (node: any) => {
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer nofollow");
  }
});

export function sanitizeFeedbackHtml(html: string): string {
  return purify.sanitize(html || "", {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: ["allowfullscreen", "frameborder", "target", "referrerpolicy"],
    FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"],
    ALLOW_DATA_ATTR: false,
  });
}

const CSS = `
.feedback-content { overflow-wrap: anywhere; line-height: 1.6; font-size: 0.9rem; }
.feedback-content p { margin: 0 0 .6em; }
.feedback-content h1, .feedback-content h2, .feedback-content h3 { font-weight: 800; margin: .8em 0 .4em; }
.feedback-content h1 { font-size: 1.3rem; } .feedback-content h2 { font-size: 1.15rem; } .feedback-content h3 { font-size: 1.02rem; }
.feedback-content ul { list-style: disc; padding-left: 1.4em; margin: 0 0 .6em; }
.feedback-content ol { list-style: decimal; padding-left: 1.4em; margin: 0 0 .6em; }
.feedback-content a { color: hsl(var(--accent)); text-decoration: underline; }
.feedback-content blockquote { border-left: 3px solid hsl(var(--accent) / .5); padding-left: .8em; margin: .6em 0; opacity: .85; }
.feedback-content pre, .feedback-content code { font-family: ui-monospace, monospace; font-size: .85em; background: hsl(var(--muted) / .4); border-radius: 6px; }
.feedback-content pre { padding: .7em; overflow-x: auto; } .feedback-content code { padding: .1em .3em; }
.feedback-content img { max-width: 100%; height: auto; border-radius: 10px; margin: .4em 0; }
.feedback-content iframe { width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: 10px; margin: .4em 0; }
.feedback-content .ql-align-center { text-align: center; } .feedback-content .ql-align-right { text-align: right; } .feedback-content .ql-align-justify { text-align: justify; }
`;

/** Renders feedback HTML safely (sanitised again in the browser, even though the server already cleaned it). */
export function RichContent({ html, className }: { html: string; className?: string }) {
  const clean = useMemo(() => sanitizeFeedbackHtml(html), [html]);
  return (
    <>
      <style>{CSS}</style>
      <div className={cn("feedback-content", className)} dangerouslySetInnerHTML={{ __html: clean }} />
    </>
  );
}
