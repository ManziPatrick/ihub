import mongoose from 'mongoose';
import { User } from '../models/User';
import { Course } from '../models/Course';
import { CourseProgress } from '../models/CourseProgress';
import { AssignmentSubmission } from '../models/AssignmentSubmission';
import { requirePermission } from './permissions';

const sid = (v: any) => (v == null ? '' : String(v));
const iso = (d: any) => (d ? new Date(d).toISOString() : null);

/** Who may see a course's students: super admin, admin with the "courses" permission, or the course's own trainer. */
export function assertCanManageCourse(context: any, course: any) {
  if (!context.user) throw new Error('Not authenticated');
  const role = context.user.role;
  if (role === 'super_admin') return;
  if (role === 'admin') {
    requirePermission(context, 'courses');
    return;
  }
  if (role === 'trainer' && sid(course.instructor) === sid(context.user.id)) return;
  throw new Error('Not authorized to view students of this course');
}

function flattenLessons(course: any) {
  const out: any[] = [];
  (course.modules || []).forEach((m: any) => {
    (m.lessons || []).forEach((l: any) => out.push({ moduleTitle: m.title, lesson: l }));
  });
  return out;
}

const isExamLesson = (l: any) => (l.assignmentQuestions || []).length > 0;

/** Reasons an exam attempt looks suspicious, from the signals the browser reported. */
function flagReasons(integrity: any): string[] {
  if (!integrity) return [];
  const r: string[] = [];
  if (integrity.pasteCount > 0) r.push(`Pasted text ${integrity.pasteCount} time${integrity.pasteCount > 1 ? 's' : ''} (${integrity.pastedChars || 0} characters)`);
  if (integrity.copyCount > 0) r.push(`Copied text ${integrity.copyCount} time${integrity.copyCount > 1 ? 's' : ''}`);
  if (integrity.cutCount > 0) r.push(`Cut text ${integrity.cutCount} time${integrity.cutCount > 1 ? 's' : ''}`);
  if (integrity.tabSwitches > 0) r.push(`Left the exam tab ${integrity.tabSwitches} time${integrity.tabSwitches > 1 ? 's' : ''}`);
  if (integrity.fullscreenExits > 0) r.push(`Exited fullscreen ${integrity.fullscreenExits} time${integrity.fullscreenExits > 1 ? 's' : ''}`);
  if (integrity.autoSubmitted) r.push('Exam was auto-submitted after too many violations');
  return r;
}

function completedLessonIds(user: any, progress: any, courseId: string, validIds: Set<string>) {
  const done = new Set<string>();
  (user?.completedLessons || []).forEach((cl: any) => {
    if (sid(cl.courseId) === courseId && validIds.has(sid(cl.lessonId))) done.add(sid(cl.lessonId));
  });
  (progress?.lessons || []).forEach((lp: any) => {
    if (lp.completed && validIds.has(sid(lp.lessonId))) done.add(sid(lp.lessonId));
  });
  return done;
}

function statusOf(done: number, total: number, progress: any, timeSpent: number) {
  if (total > 0 && done >= total) return 'completed';
  if (progress?.status === 'dropped') return 'dropped';
  if (done > 0 || timeSpent > 0) return 'in_progress';
  return 'not_started';
}

const userFields = 'username fullName email avatar phone role completedLessons';

export const courseStudentsResolvers = {
  Query: {
    courseStudentsOverview: async (_: any, { courseId }: { courseId: string }, context: any) => {
      if (!mongoose.Types.ObjectId.isValid(courseId)) throw new Error('Invalid course ID');
      const course: any = await Course.findById(courseId).lean();
      if (!course) throw new Error('Course not found');
      assertCanManageCourse(context, course);

      const lessons = flattenLessons(course);
      const validIds = new Set<string>(lessons.map((x) => sid(x.lesson._id)));
      const totalLessons = lessons.length;
      const enrolledIds = (course.studentsEnrolled || []).map(sid);

      const [users, progresses, submissions] = await Promise.all([
        User.find({ _id: { $in: enrolledIds } }).select(userFields).lean(),
        CourseProgress.find({ courseId }).lean(),
        AssignmentSubmission.find({ courseId }).select('userId grade integrity').lean(),
      ]);
      const progressByUser = new Map<string, any>(progresses.map((p: any) => [sid(p.userId), p]));
      const subsByUser = new Map<string, any[]>();
      submissions.forEach((s: any) => {
        const k = sid(s.userId);
        if (!subsByUser.has(k)) subsByUser.set(k, []);
        subsByUser.get(k)!.push(s);
      });

      const items = (users as any[]).map((u) => {
        const uid = sid(u._id);
        const p = progressByUser.get(uid);
        const done = completedLessonIds(u, p, courseId, validIds).size;
        const timeSpent = p?.totalTimeSpent || (p?.lessons || []).reduce((a: number, l: any) => a + (l.timeSpent || 0), 0) || 0;
        const subs = subsByUser.get(uid) || [];
        const graded = subs.filter((s) => typeof s.grade === 'number');
        const flagged = subs.filter((s) => flagReasons(s.integrity).length > 0);
        const sum = (f: (i: any) => number) => subs.reduce((a, s) => a + (s.integrity ? f(s.integrity) || 0 : 0), 0);
        return {
          user: { ...u, id: uid },
          enrolledAt: iso(p?.createdAt),
          status: statusOf(done, totalLessons, p, timeSpent),
          progress: totalLessons > 0 ? Math.round((done / totalLessons) * 100) : 0,
          completedLessons: done,
          totalLessons,
          timeSpent,
          lastAccessed: iso(p?.lastAccessed),
          examsTaken: subs.length,
          examAverage: graded.length ? Math.round(graded.reduce((a, s) => a + s.grade, 0) / graded.length) : null,
          flaggedExams: flagged.length,
          violations: sum((i) => (i.tabSwitches || 0) + (i.fullscreenExits || 0)),
          pasteCount: sum((i) => i.pasteCount),
        };
      });
      items.sort((a, b) => (a.user.fullName || a.user.username || '').localeCompare(b.user.fullName || b.user.username || ''));

      return {
        courseId,
        courseTitle: course.title,
        totalLessons,
        passingScore: course.passingScore || 70,
        items,
      };
    },

    courseStudentDetail: async (_: any, { courseId, userId }: { courseId: string; userId: string }, context: any) => {
      if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(userId)) throw new Error('Invalid ID');
      const course: any = await Course.findById(courseId).lean();
      if (!course) throw new Error('Course not found');
      assertCanManageCourse(context, course);

      const enrolled = (course.studentsEnrolled || []).some((id: any) => sid(id) === userId);
      const [user, progress, submissions] = await Promise.all([
        User.findById(userId).select(userFields).lean() as any,
        CourseProgress.findOne({ courseId, userId }).lean() as any,
        AssignmentSubmission.find({ courseId, userId }).sort({ updatedAt: -1 }).lean() as any,
      ]);
      if (!user) throw new Error('Student not found');
      if (!enrolled && !progress) throw new Error('This student is not enrolled in the course');

      const lessons = flattenLessons(course);
      const validIds = new Set<string>(lessons.map((x) => sid(x.lesson._id)));
      const done = completedLessonIds(user, progress, courseId, validIds);
      const lpById = new Map<string, any>((progress?.lessons || []).map((l: any) => [sid(l.lessonId), l]));
      const lessonById = new Map<string, any>(lessons.map((x) => [sid(x.lesson._id), x]));

      const lessonRows = lessons.map(({ moduleTitle, lesson }) => {
        const id = sid(lesson._id);
        const lp = lpById.get(id);
        return {
          lessonId: id,
          moduleTitle,
          title: lesson.title,
          type: lesson.type || null,
          completed: done.has(id),
          timeSpent: lp?.timeSpent || 0,
          visits: lp?.visits || 0,
          lastAccessed: iso(lp?.lastAccessed),
          hasExam: isExamLesson(lesson) || !!lesson.isAssignment || lesson.type === 'assignment',
        };
      });

      const passing = course.passingScore || 70;
      const exams = (submissions as any[]).map((s) => {
        const found = lessonById.get(sid(s.lessonId));
        const lesson = found?.lesson;
        const questions: any[] = lesson?.assignmentQuestions || [];
        const byQ = new Map<string, any>((s.answers || []).map((a: any) => [sid(a.questionId), a]));
        const isExam = questions.length > 0;
        const maxScore = questions.reduce((a, q) => a + (q.points || 10), 0);

        const answers = questions.map((q) => {
          const a = byQ.get(sid(q._id));
          const pts = q.points || 10;
          let studentAnswer: string | null = a?.answerText ?? null;
          let correctAnswer: string | null = null;
          let isCorrect: boolean | null = null;
          if (q.type === 'mcq') {
            const idx = a ? parseInt(a.answerText, 10) : NaN;
            if (!Number.isNaN(idx) && q.options?.[idx] != null) studentAnswer = q.options[idx];
            correctAnswer = q.options?.[q.correctOptionIndex] ?? null;
            isCorrect = a ? idx === q.correctOptionIndex : false;
          }
          return {
            questionId: sid(q._id),
            questionText: q.questionText,
            questionType: q.type,
            options: q.options || [],
            studentAnswer,
            correctAnswer,
            isCorrect,
            score: a?.score ?? 0,
            maxScore: pts,
            aiFeedback: a?.aiFeedback || null,
          };
        });

        const reasons = flagReasons(s.integrity);
        return {
          id: sid(s._id),
          lessonId: sid(s.lessonId),
          lessonTitle: lesson?.title || 'Removed lesson',
          moduleTitle: found?.moduleTitle || null,
          kind: isExam ? 'exam' : 'assignment',
          grade: typeof s.grade === 'number' ? s.grade : null,
          totalScore: s.totalScore ?? null,
          maxScore: isExam ? maxScore : null,
          passed: typeof s.grade === 'number' ? s.grade >= passing : null,
          status: s.status,
          timeTaken: s.timeTaken ?? null,
          timeLimit: lesson?.assignmentConfig?.timeLimit || null,
          submittedAt: iso(s.updatedAt || s.createdAt) as string,
          content: isExam ? null : s.content || null,
          feedback: s.feedback || null,
          integrity: s.integrity
            ? { ...s.integrity, events: s.integrity.events || [] }
            : null,
          flagged: reasons.length > 0,
          flagReasons: reasons,
          answers: isExam ? answers : [],
        };
      });

      const totalLessons = lessons.length;
      const timeSpent = progress?.totalTimeSpent || lessonRows.reduce((a, l) => a + l.timeSpent, 0);
      return {
        user: { ...user, id: sid(user._id) },
        courseId,
        courseTitle: course.title,
        passingScore: passing,
        enrolledAt: iso(progress?.createdAt),
        status: statusOf(done.size, totalLessons, progress, timeSpent),
        progress: totalLessons > 0 ? Math.round((done.size / totalLessons) * 100) : 0,
        completedLessons: done.size,
        totalLessons,
        totalTimeSpent: timeSpent,
        lastAccessed: iso(progress?.lastAccessed),
        lessons: lessonRows,
        exams,
      };
    },
  },
};

/** Clamp and sanitise the integrity report sent by the browser before storing it. */
export function sanitizeIntegrity(raw: any) {
  if (!raw || typeof raw !== 'object') return undefined;
  const n = (v: any, max = 100000) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const events = Array.isArray(raw.events)
    ? raw.events.slice(0, 200).map((e: any) => ({
        type: String(e?.type || '').slice(0, 24),
        at: e?.at == null ? undefined : n(e.at, 86400),
        page: e?.page == null ? undefined : n(e.page, 1000),
        chars: e?.chars == null ? undefined : n(e.chars),
      }))
    : [];
  return {
    tabSwitches: n(raw.tabSwitches),
    fullscreenExits: n(raw.fullscreenExits),
    pasteCount: n(raw.pasteCount),
    copyCount: n(raw.copyCount),
    cutCount: n(raw.cutCount),
    pastedChars: n(raw.pastedChars, 10000000),
    autoSubmitted: !!raw.autoSubmitted,
    events,
  };
}
