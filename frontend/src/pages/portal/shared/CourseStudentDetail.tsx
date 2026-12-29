import { Fragment, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@apollo/client/react";
import { toast } from "sonner";
import { RichContent } from "@/components/portal/feedback/RichContent";
import { PortalLayout } from "@/components/portal/PortalLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListSkeleton } from "@/components/ui/list-skeleton";
import { cn } from "@/lib/utils";
import { COURSE_STUDENT_DETAIL, GRADE_EXAM_ANSWERS } from "@/lib/graphql/courseStudents";
import { StudentFeedbackTab } from "@/components/portal/feedback/StudentFeedbackTab";
import {
  AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, ClipboardPaste, Clock, Copy, GraduationCap,
  Maximize2, ShieldCheck, TrendingUp, XCircle, EyeOff, Scissors, Timer,
} from "lucide-react";
import { STATUS_LABEL, STATUS_STYLE, formatClock, formatDate, formatDateTime, formatDuration } from "./courseStudentsUtils";

const EVENT_LABEL: Record<string, { label: string; icon: any }> = {
  paste: { label: "Pasted text", icon: ClipboardPaste },
  copy: { label: "Copied text", icon: Copy },
  cut: { label: "Cut text", icon: Scissors },
  tab_switch: { label: "Left the exam tab", icon: EyeOff },
  fullscreen_exit: { label: "Exited fullscreen", icon: Maximize2 },
};

function Stat({ icon: Icon, label, value, sub }: { icon: any; label: string; value: React.ReactNode; sub?: string }) {
  return (
    <Card className="border-border/30">
      <CardContent className="p-4 flex items-center gap-3">
        <Icon className="w-5 h-5 text-accent shrink-0" />
        <div className="min-w-0">
          <p className="text-xl font-black leading-none truncate">{value}</p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">{label}</p>
          {sub && <p className="text-[10px] text-muted-foreground">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function IntegrityPanel({ exam }: { exam: any }) {
  const ig = exam.integrity;
  if (!ig) {
    return (
      <div className="rounded-xl border border-border/30 bg-muted/10 p-3 text-xs text-muted-foreground">
        Behaviour tracking was not recorded for this attempt (it was submitted before tracking was added, or from an older app version).
      </div>
    );
  }
  if (!exam.flagged) {
    return (
      <div className="rounded-xl border border-green-500/20 bg-green-500/5 p-3 text-xs text-green-500 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4" /> No copy, paste or window switching was detected during this exam.
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold text-red-500">
        <AlertTriangle className="w-4 h-4" /> Suspicious activity detected
      </div>
      <ul className="text-xs space-y-1">
        {exam.flagReasons.map((r: string) => (
          <li key={r} className="flex items-start gap-2"><span className="mt-1.5 w-1 h-1 rounded-full bg-red-500 shrink-0" />{r}</li>
        ))}
      </ul>
      {ig.events?.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">Timeline (time since exam start)</p>
          <div className="flex flex-wrap gap-1.5">
            {ig.events.map((e: any, i: number) => {
              const meta = EVENT_LABEL[e.type] || { label: e.type, icon: AlertTriangle };
              const Icon = meta.icon;
              return (
                <span key={i} className="inline-flex items-center gap-1 rounded-lg border border-border/30 bg-background px-2 py-1 text-[10px]">
                  <Icon className="w-3 h-3 text-red-400" />
                  {formatClock(e.at)} · {meta.label}{e.chars ? ` (${e.chars} chars)` : ""}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ExamCard({ exam, passingScore, onSaved }: { exam: any; passingScore: number; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string>(exam.feedback || "");
  const [gradeExam, { loading: saving }] = useMutation(GRADE_EXAM_ANSWERS);

  const markOf = (a: any) => (marks[a.questionId] !== undefined ? marks[a.questionId] : String(a.score ?? 0));
  const dirty = Object.keys(marks).length > 0 || note !== (exam.feedback || "");

  const saveMarks = async () => {
    const payload = Object.entries(marks).map(([questionId, v]) => ({ questionId, score: Math.max(0, Math.floor(Number(v) || 0)) }));
    try {
      await gradeExam({ variables: { submissionId: exam.id, marks: payload, feedback: note } });
      toast.success("Marks saved. The student has been notified.");
      setMarks({});
      onSaved();
    } catch (err: any) {
      toast.error(err?.message || "Could not save marks");
    }
  };
  const isExam = exam.kind === "exam";
  const overTime = exam.timeLimit && exam.timeTaken && exam.timeTaken > exam.timeLimit * 60;
  return (
    <Card className={cn("border-border/30", exam.flagged && "border-red-500/30")}>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm">{exam.lessonTitle}</h3>
              <Badge variant="outline" className="text-[9px] uppercase">{exam.kind}</Badge>
              {exam.flagged && <Badge className="bg-red-500/10 text-red-500 border-red-500/20 text-[9px] font-black uppercase">Flagged</Badge>}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">{exam.moduleTitle} · submitted {formatDateTime(exam.submittedAt)}</p>
          </div>
          <div className="text-right">
            {exam.grade != null ? (
              <>
                <p className={cn("text-2xl font-black leading-none", exam.passed ? "text-green-500" : "text-red-500")}>{exam.grade}%</p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {exam.totalScore != null && exam.maxScore != null ? `${exam.totalScore}/${exam.maxScore} marks · ` : ""}
                  {exam.passed ? "Passed" : "Not passed"} (pass mark {passingScore}%)
                </p>
              </>
            ) : (
              <Badge variant="outline" className="capitalize">{exam.status}</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5"><Timer className="w-3.5 h-3.5 text-accent" /> Time taken: <b>{formatDuration(exam.timeTaken)}</b>
            {exam.timeLimit ? <span className="text-muted-foreground">of {exam.timeLimit} min</span> : null}
            {overTime ? <span className="text-red-500 font-bold">· over the limit</span> : null}
          </span>
          <span className="inline-flex items-center gap-1.5"><GraduationCap className="w-3.5 h-3.5 text-accent" /> Status: <b className="capitalize">{exam.status.replace("_", " ")}</b></span>
        </div>

        {isExam && <IntegrityPanel exam={exam} />}

        {exam.feedback && <p className="text-xs text-muted-foreground italic">{exam.feedback}</p>}
        {!isExam && exam.content && (
          <div className="rounded-xl border border-border/30 bg-muted/10 p-3 text-xs whitespace-pre-wrap break-words">{exam.content}</div>
        )}

        {isExam && exam.answers.length > 0 && (
          <div>
            <Button variant="ghost" size="sm" className="-ml-2 text-xs" onClick={() => setOpen((o) => !o)}>
              {open ? <ChevronDown className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 mr-1" />}
              {open ? "Hide" : "Show"} answers ({exam.answers.length} questions)
            </Button>
            {open && (
              <div className="mt-2 space-y-3">
                {exam.answers.map((a: any, i: number) => {
                  const mcq = a.questionType === "mcq";
                  return (
                    <div key={a.questionId} className="rounded-xl border border-border/30 p-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-bold"><span className="text-muted-foreground mr-1">Q{i + 1}.</span>{a.questionText}</p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {mcq && (a.isCorrect
                            ? <CheckCircle2 className="w-4 h-4 text-green-500" />
                            : <XCircle className="w-4 h-4 text-red-500" />)}
                          <label className="flex items-center gap-1 text-xs font-black">
                            <input
                              type="number"
                              min={0}
                              max={a.maxScore}
                              value={markOf(a)}
                              onChange={(e) => setMarks((m) => ({ ...m, [a.questionId]: e.target.value }))}
                              className="w-14 rounded-md border border-border/50 bg-background px-1.5 py-0.5 text-center text-xs"
                              aria-label={`Mark for question ${i + 1}`}
                            />
                            <span className="text-muted-foreground">/ {a.maxScore}</span>
                          </label>
                        </div>
                      </div>
                      <div className="text-xs space-y-1">
                        <div>
                          <span className="text-muted-foreground">Student answered: </span>
                          {a.studentAnswer
                            ? (mcq
                                ? <span className={cn("font-medium whitespace-pre-wrap break-words", a.isCorrect ? "text-green-500" : "text-red-500")}>{a.studentAnswer}</span>
                                : <RichContent html={a.studentAnswer} className="mt-1 rounded-lg border border-border/30 bg-muted/10 p-2 whitespace-pre-wrap" />)
                            : <span className="italic text-muted-foreground">No answer</span>}
                        </div>
                        {mcq && !a.isCorrect && a.correctAnswer && (
                          <p><span className="text-muted-foreground">Correct answer: </span><span className="font-medium text-green-500">{a.correctAnswer}</span></p>
                        )}
                        {a.aiFeedback && !mcq && <p className="text-muted-foreground italic">Feedback: {a.aiFeedback}</p>}
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-xl border border-border/30 p-3 space-y-2">
                  <label className="text-xs font-bold" htmlFor={`note-${exam.id}`}>Comment to the student (optional)</label>
                  <textarea
                    id={`note-${exam.id}`}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    className="w-full rounded-md border border-border/50 bg-background p-2 text-xs"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[10px] text-muted-foreground">Change any mark, then save. The grade is recalculated and the student is notified.</p>
                    <Button size="sm" onClick={saveMarks} disabled={!dirty || saving}>
                      {saving ? "Saving..." : "Save marks"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function QuizCard({ quiz }: { quiz: any }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="border-border/30">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-sm">{quiz.lessonTitle}</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">{quiz.moduleTitle} · taken {formatDateTime(quiz.submittedAt)}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black leading-none">{quiz.percent}%</p>
            <p className="text-[10px] text-muted-foreground mt-1">{quiz.correct}/{quiz.total} correct{quiz.timeTaken != null ? ` · ${formatDuration(quiz.timeTaken)}` : ""}</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="-ml-2 text-xs" onClick={() => setOpen((o) => !o)}>
          {open ? <ChevronDown className="w-4 h-4 mr-1" /> : <ChevronRight className="w-4 h-4 mr-1" />}
          {open ? "Hide" : "Show"} answers ({quiz.answers.length} questions)
        </Button>
        {open && (
          <div className="space-y-3">
            {quiz.answers.map((a: any) => (
              <div key={a.questionIndex} className="rounded-xl border border-border/30 p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-bold"><span className="text-muted-foreground mr-1">Q{a.questionIndex + 1}.</span>{a.questionText}</p>
                  {a.matching
                    ? <Badge variant="outline" className="text-[9px] uppercase shrink-0">Matching</Badge>
                    : a.isCorrect
                      ? <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                      : <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                </div>
                {!a.matching && (
                  <div className="text-xs space-y-1">
                    <p>
                      <span className="text-muted-foreground">Student answered: </span>
                      {a.selectedAnswer
                        ? <span className={cn("font-medium break-words", a.isCorrect ? "text-green-500" : "text-red-500")}>{a.selectedAnswer}</span>
                        : <span className="italic text-muted-foreground">No answer</span>}
                    </p>
                    {!a.isCorrect && a.correctAnswer && (
                      <p><span className="text-muted-foreground">Correct answer: </span><span className="font-medium text-green-500">{a.correctAnswer}</span></p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function CourseStudentDetail() {
  const { courseId = "", userId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const { data, loading, error, refetch } = useQuery(COURSE_STUDENT_DETAIL, {
    variables: { courseId, userId },
    skip: !courseId || !userId,
    fetchPolicy: "network-only",
  });
  const d = (data as any)?.courseStudentDetail;

  const byModule = useMemo(() => {
    const groups: { title: string; lessons: any[] }[] = [];
    (d?.lessons || []).forEach((l: any) => {
      let g = groups.find((x) => x.title === l.moduleTitle);
      if (!g) { g = { title: l.moduleTitle, lessons: [] }; groups.push(g); }
      g.lessons.push(l);
    });
    return groups;
  }, [d]);

  const examAvg = useMemo(() => {
    const graded = (d?.exams || []).filter((e: any) => e.grade != null);
    return graded.length ? Math.round(graded.reduce((a: number, e: any) => a + e.grade, 0) / graded.length) : null;
  }, [d]);
  const flaggedCount = (d?.exams || []).filter((e: any) => e.flagged).length;

  return (
    <PortalLayout>
      <div className="space-y-6">
        <div>
          <Button variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground" onClick={() => navigate(`/portal/course-students/${courseId}`)}>
            <ArrowLeft className="w-4 h-4 mr-1" /> All students
          </Button>
          {d && (
            <div className="flex flex-wrap items-center gap-4">
              {d.user.avatar ? (
                <img src={d.user.avatar} alt="" className="w-14 h-14 rounded-full object-cover border border-border/30" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-accent/15 text-accent text-lg font-black flex items-center justify-center">
                  {(d.user.fullName || d.user.username || "?")[0]?.toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-2xl font-black tracking-tight">{d.user.fullName || d.user.username}</h1>
                <p className="text-sm text-muted-foreground">
                  {d.user.email}{d.user.phone ? ` · ${d.user.phone}` : ""} ·{" "}
                  <Link to={`/portal/course-students/${courseId}`} className="hover:text-accent">{d.courseTitle}</Link>
                </p>
              </div>
              <Badge className={cn("text-[10px] font-black uppercase", STATUS_STYLE[d.status])}>{STATUS_LABEL[d.status] || d.status}</Badge>
            </div>
          )}
        </div>

        {loading ? (
          <ListSkeleton />
        ) : error ? (
          <Card className="border-destructive/30"><CardContent className="p-6 text-sm text-destructive">{error.message}</CardContent></Card>
        ) : d ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Stat icon={TrendingUp} label="Progress" value={`${d.progress}%`} sub={`${d.completedLessons} of ${d.totalLessons} lessons`} />
              <Stat icon={Clock} label="Time spent" value={formatDuration(d.totalTimeSpent)} sub={`Last active ${formatDate(d.lastAccessed)}`} />
              <Stat icon={GraduationCap} label="Exam average" value={examAvg != null ? `${examAvg}%` : "—"} sub={`${d.exams.length} attempt${d.exams.length === 1 ? "" : "s"}`} />
              <Stat icon={flaggedCount ? AlertTriangle : ShieldCheck} label="Exam integrity" value={flaggedCount ? `${flaggedCount} flagged` : "Clean"} sub={d.enrolledAt ? `Enrolled ${formatDate(d.enrolledAt)}` : undefined} />
            </div>

            <div className="h-2.5 rounded-full bg-muted/40 overflow-hidden">
              <div className={cn("h-full rounded-full transition-all", d.progress >= 100 ? "bg-green-500" : "bg-accent")} style={{ width: `${d.progress}%` }} />
            </div>

            <Tabs defaultValue={tabParam === "feedback" ? "feedback" : d.exams.length ? "exams" : d.quizAttempts.length ? "quizzes" : "lessons"}>
              <TabsList>
                <TabsTrigger value="exams">Exams &amp; answers ({d.exams.length})</TabsTrigger>
                <TabsTrigger value="quizzes">Quizzes ({d.quizAttempts.length})</TabsTrigger>
                <TabsTrigger value="lessons">Lessons &amp; time ({d.lessons.length})</TabsTrigger>
                <TabsTrigger value="feedback">Feedback</TabsTrigger>
              </TabsList>

              <TabsContent value="exams" className="space-y-4 mt-4">
                {d.exams.length === 0 ? (
                  <Card className="border-border/30"><CardContent className="p-8 text-center text-sm text-muted-foreground">This student has not submitted any exam or assignment yet.</CardContent></Card>
                ) : (
                  d.exams.map((e: any) => <ExamCard key={e.id} exam={e} passingScore={d.passingScore} onSaved={() => { refetch(); }} />)
                )}
              </TabsContent>

              <TabsContent value="quizzes" className="space-y-4 mt-4">
                {d.quizAttempts.length === 0 ? (
                  <Card className="border-border/30"><CardContent className="p-8 text-center text-sm text-muted-foreground">No lesson quiz answers recorded yet. Quizzes taken from now on are saved here.</CardContent></Card>
                ) : (
                  d.quizAttempts.map((q: any) => <QuizCard key={q.id} quiz={q} />)
                )}
              </TabsContent>

              <TabsContent value="feedback" className="mt-4">
                <StudentFeedbackTab courseId={courseId} studentId={userId} studentName={d.user.fullName || d.user.username} />
              </TabsContent>

              <TabsContent value="lessons" className="mt-4">
                <div className="rounded-2xl border border-border/30 overflow-hidden bg-card shadow-card">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-border/40 bg-muted/20 text-[10px] uppercase font-black text-muted-foreground tracking-widest">
                          <th className="px-4 py-3">Lesson</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Done</th>
                          <th className="px-4 py-3">Time spent</th>
                          <th className="px-4 py-3 text-center">Visits</th>
                          <th className="px-4 py-3">Last opened</th>
                        </tr>
                      </thead>
                      <tbody>
                        {byModule.map((g) => (
                          <Fragment key={g.title}>
                            <tr className="bg-muted/10">
                              <td colSpan={6} className="px-4 py-2 text-[10px] font-black uppercase tracking-widest text-accent">{g.title}</td>
                            </tr>
                            {g.lessons.map((l: any) => (
                              <tr key={l.lessonId} className="border-b border-border/20 last:border-0">
                                <td className="px-4 py-2.5 text-xs font-medium">{l.title}{l.hasExam && <Badge variant="outline" className="ml-2 text-[8px] uppercase">exam</Badge>}</td>
                                <td className="px-4 py-2.5 text-xs text-muted-foreground capitalize">{l.type || "—"}</td>
                                <td className="px-4 py-2.5">{l.completed ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <span className="text-muted-foreground text-xs">—</span>}</td>
                                <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatDuration(l.timeSpent)}</td>
                                <td className="px-4 py-2.5 text-xs text-center">{l.visits || "—"}</td>
                                <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatDate(l.lastAccessed)}</td>
                              </tr>
                            ))}
                          </Fragment>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </>
        ) : null}
      </div>
    </PortalLayout>
  );
}
