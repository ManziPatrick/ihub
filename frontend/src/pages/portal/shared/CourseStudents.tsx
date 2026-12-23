import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@apollo/client/react";
import { PortalLayout } from "@/components/portal/PortalLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { cn } from "@/lib/utils";
import { COURSE_STUDENTS_OVERVIEW } from "@/lib/graphql/courseStudents";
import { BroadcastFeedbackDialog } from "@/components/portal/feedback/BroadcastFeedbackDialog";
import { ArrowLeft, Search, Users, TrendingUp, CheckCircle2, ShieldAlert, Download, ChevronRight, Clock, MessageSquarePlus } from "lucide-react";
import { STATUS_LABEL, STATUS_STYLE, csvEscape, formatDate, formatDuration } from "./courseStudentsUtils";

const PAGE = 25;
const FILTERS = [
  { key: "all", label: "All" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "not_started", label: "Not started" },
  { key: "flagged", label: "Flagged in exams" },
];

function initials(u: any) {
  const n = (u?.fullName || u?.username || "?").trim();
  return n.split(/\s+/).slice(0, 2).map((p: string) => p[0]?.toUpperCase()).join("") || "?";
}

export default function CourseStudents() {
  const { courseId = "" } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [visible, setVisible] = useState(PAGE);
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  const { data, loading, error } = useQuery(COURSE_STUDENTS_OVERVIEW, {
    variables: { courseId },
    skip: !courseId,
    fetchPolicy: "network-only",
  });
  const overview = (data as any)?.courseStudentsOverview;
  const items: any[] = useMemo(() => overview?.items || [], [overview]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (filter === "flagged" ? r.flaggedExams === 0 : filter !== "all" && r.status !== filter) return false;
      if (!q) return true;
      return [r.user.fullName, r.user.username, r.user.email, r.user.phone].some((v) => v && String(v).toLowerCase().includes(q));
    });
  }, [items, search, filter]);

  const stats = useMemo(() => {
    const n = items.length;
    return {
      total: n,
      avgProgress: n ? Math.round(items.reduce((a, r) => a + r.progress, 0) / n) : 0,
      completed: items.filter((r) => r.status === "completed").length,
      flagged: items.filter((r) => r.flaggedExams > 0).length,
    };
  }, [items]);

  const exportCsv = () => {
    const head = ["Name", "Username", "Email", "Phone", "Status", "Progress %", "Lessons done", "Total lessons", "Time spent (min)", "Last active", "Exams taken", "Exam average %", "Flagged exams", "Violations", "Pastes"];
    const rows = filtered.map((r) => [
      r.user.fullName || "", r.user.username, r.user.email, r.user.phone || "", STATUS_LABEL[r.status] || r.status,
      r.progress, r.completedLessons, r.totalLessons, Math.round((r.timeSpent || 0) / 60), r.lastAccessed ? new Date(r.lastAccessed).toISOString() : "",
      r.examsTaken, r.examAverage ?? "", r.flaggedExams, r.violations, r.pasteCount,
    ]);
    const csv = [head, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(overview?.courseTitle || "course").replace(/[^a-z0-9]+/gi, "-")}-students.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shown = filtered.slice(0, visible);

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to courses
            </Button>
            <h1 className="text-2xl font-black tracking-tight truncate">{overview?.courseTitle || "Course students"}</h1>
            <p className="text-sm text-muted-foreground">Everyone enrolled in this course, their progress and exam results.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="gold" onClick={() => setBroadcastOpen(true)} disabled={!items.length}>
              <MessageSquarePlus className="w-4 h-4 mr-2" /> Message everyone
            </Button>
            <Button variant="outline" onClick={exportCsv} disabled={!filtered.length}>
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Users, label: "Enrolled", value: stats.total },
            { icon: TrendingUp, label: "Average progress", value: `${stats.avgProgress}%` },
            { icon: CheckCircle2, label: "Completed", value: stats.completed },
            { icon: ShieldAlert, label: "Flagged in exams", value: stats.flagged },
          ].map((s) => (
            <Card key={s.label} className="border-border/30">
              <CardContent className="p-4 flex items-center gap-3">
                <s.icon className="w-5 h-5 text-accent shrink-0" />
                <div>
                  <p className="text-xl font-black leading-none">{s.value}</p>
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search name, username, email or phone..."
              className="pl-9"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setVisible(PAGE); }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Button
                key={f.key}
                size="sm"
                variant={filter === f.key ? "gold" : "outline"}
                className="h-8 text-xs"
                onClick={() => { setFilter(f.key); setVisible(PAGE); }}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <ListSkeleton />
        ) : error ? (
          <Card className="border-destructive/30"><CardContent className="p-6 text-sm text-destructive">{error.message}</CardContent></Card>
        ) : filtered.length === 0 ? (
          <Card className="border-border/30"><CardContent className="p-10 text-center text-muted-foreground text-sm">
            {items.length === 0 ? "No students are enrolled in this course yet." : "No students match your search or filter."}
          </CardContent></Card>
        ) : (
          <div className="rounded-2xl border border-border/30 overflow-hidden bg-card shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border/40 bg-muted/20 text-[10px] uppercase font-black text-muted-foreground tracking-widest">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3 min-w-[180px]">Progress</th>
                    <th className="px-4 py-3">Time spent</th>
                    <th className="px-4 py-3">Last active</th>
                    <th className="px-4 py-3 text-center">Exams</th>
                    <th className="px-4 py-3">Exam integrity</th>
                    <th className="px-4 py-3 w-8" />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr
                      key={r.user.id}
                      className="border-b border-border/20 last:border-0 hover:bg-muted/10 cursor-pointer transition-colors"
                      onClick={() => navigate(`/portal/course-students/${courseId}/${r.user.id}`)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          {r.user.avatar ? (
                            <img src={r.user.avatar} alt="" className="w-9 h-9 rounded-full object-cover border border-border/30" />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-accent/15 text-accent text-xs font-black flex items-center justify-center">{initials(r.user)}</div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/portal/course-students/${courseId}/${r.user.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-bold text-foreground text-xs hover:text-accent truncate block max-w-[220px]"
                            >
                              {r.user.fullName || r.user.username}
                            </Link>
                            <p className="text-[10px] text-muted-foreground truncate max-w-[220px]">{r.user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-muted/40 overflow-hidden">
                            <div className={cn("h-full rounded-full", r.progress >= 100 ? "bg-green-500" : "bg-accent")} style={{ width: `${r.progress}%` }} />
                          </div>
                          <span className="text-xs font-bold w-9 text-right">{r.progress}%</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge className={cn("text-[8px] px-1.5 py-0 h-4 font-black uppercase", STATUS_STYLE[r.status])}>{STATUS_LABEL[r.status] || r.status}</Badge>
                          <span className="text-[10px] text-muted-foreground">{r.completedLessons}/{r.totalLessons} lessons</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-muted-foreground" />{formatDuration(r.timeSpent)}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{formatDate(r.lastAccessed)}</td>
                      <td className="px-4 py-3 text-center text-xs">
                        {r.examsTaken ? (
                          <>
                            <span className="font-black">{r.examAverage ?? "—"}{r.examAverage != null && "%"}</span>
                            <span className="block text-[10px] text-muted-foreground">{r.examsTaken} taken</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.flaggedExams > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {r.pasteCount > 0 && <Badge className="bg-red-500/10 text-red-500 border-red-500/20 text-[9px] font-bold">{r.pasteCount} paste{r.pasteCount > 1 ? "s" : ""}</Badge>}
                            {r.violations > 0 && <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 text-[9px] font-bold">{r.violations} left exam</Badge>}
                            {r.pasteCount === 0 && r.violations === 0 && <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 text-[9px] font-bold">Flagged</Badge>}
                          </div>
                        ) : r.examsTaken > 0 ? (
                          <span className="text-[11px] text-green-500 font-medium">Clean</span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-muted-foreground"><ChevronRight className="w-4 h-4" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filtered.length > shown.length && (
              <div className="p-3 text-center border-t border-border/20">
                <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE)}>
                  Show more ({filtered.length - shown.length} remaining)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
      <BroadcastFeedbackDialog courseId={courseId} studentCount={items.length} open={broadcastOpen} onOpenChange={setBroadcastOpen} />
    </PortalLayout>
  );
}
