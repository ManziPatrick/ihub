import mongoose from 'mongoose';
import { User } from '../models/User';
import { Course } from '../models/Course';
import { CourseProgress } from '../models/CourseProgress';
import { AssignmentSubmission } from '../models/AssignmentSubmission';
import { QuizAttempt } from '../models/QuizAttempt';
import { markLessonCompleteAllStores } from '../services/lesson-completion.service';
import { sendNotification } from '../services/notification.service';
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
      const [user, progress, submissions, quizDocs] = await Promise.all([
        User.findById(userId).select(userFields).lean() as any,
        CourseProgress.findOne({ courseId, userId }).lean() as any,
        AssignmentSubmission.find({ courseId, userId }).sort({ updatedAt: -1 }).lean() as any,
        QuizAttempt.find({ courseId, userId }).sort({ createdAt: -1 }).limit(100).lean() as any,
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

      const quizAttempts = (quizDocs as any[]).map((q) => {
        const found = lessonById.get(sid(q.lessonId));
        return {
          id: sid(q._id),
          lessonId: sid(q.lessonId),
          lessonTitle: found?.lesson?.title || 'Removed lesson',
          moduleTitle: found?.moduleTitle || null,
          correct: q.correct || 0,
          total: q.total || 0,
          percent: q.percent || 0,
          timeTaken: q.timeTaken ?? null,
          submittedAt: iso(q.createdAt) as string,
          answers: (q.answers || []).map((a: any) => ({
            questionIndex: a.questionIndex,
            questionText: a.questionText || null,
            options: a.options || [],
            selectedAnswer: a.selectedIndex != null ? a.options?.[a.selectedIndex] ?? null : null,
            correctAnswer: a.correctIndex != null ? a.options?.[a.correctIndex] ?? null : null,
            isCorrect: !!a.isCorrect,
            matching: !!a.matching,
          })),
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
        quizAttempts,
      };
    },
  },

  Mutation: {
    gradeExamAnswers: async (
      _: any,
      { submissionId, marks, feedback }: { submissionId: string; marks: Array<{ questionId: string; score: number }>; feedback?: string },
      context: any
    ) => {
      if (!mongoose.Types.ObjectId.isValid(submissionId)) throw new Error('Invalid submission ID');
      const submission: any = await AssignmentSubmission.findById(submissionId);
      if (!submission) throw new Error('Submission not found');
      const course: any = await Course.findById(submission.courseId).lean();
      if (!course) throw new Error('Course not found');
      assertCanManageCourse(context, course);

      const lesson = flattenLessons(course).find((x) => sid(x.lesson._id) === sid(submission.lessonId))?.lesson;
      const questions: any[] = lesson?.assignmentQuestions || [];
      if (questions.length === 0) throw new Error('This submission has no exam questions to mark');
      const qById = new Map<string, any>(questions.map((q) => [sid(q._id), q]));

      for (const m of marks || []) {
        const q = qById.get(sid(m.questionId));
        if (!q) throw new Error('Unknown question');
        const max = q.points || 10;
        const score = Math.max(0, Math.min(max, Math.floor(Number(m.score) || 0)));
        const existing = (submission.answers || []).find((a: any) => sid(a.questionId) === sid(m.questionId));
        if (existing) existing.score = score;
        else submission.answers.push({ questionId: sid(m.questionId), answerText: '', score });
      }

      const byQ = new Map<string, any>((submission.answers || []).map((a: any) => [sid(a.questionId), a]));
      let earned = 0;
      let possible = 0;
      for (const q of questions) {
        const max = q.points || 10;
        possible += max;
        earned += Math.min(byQ.get(sid(q._id))?.score || 0, max);
      }
      const passing = course.passingScore || 50;
      const grade = possible > 0 ? Math.round((earned / possible) * 100) : 0;
      submission.totalScore = earned;
      submission.grade = grade;
      submission.status = grade >= passing ? 'approved' : 'failed';
      if (typeof feedback === 'string') submission.feedback = feedback.slice(0, 5000);
      await submission.save();

      if (grade >= passing) {
        try {
          await markLessonCompleteAllStores(sid(submission.userId), sid(submission.courseId), sid(submission.lessonId));
        } catch (err) {
          console.error('[gradeExamAnswers] could not mark lesson complete:', err);
        }
      }

      try {
        await sendNotification(sid(submission.userId), {
          type: 'assignment_graded',
          title: 'Your exam was marked',
          message: `${course.title}: ${lesson?.title || 'Exam'} - you scored ${grade}%.`,
          link: `/portal/student/courses/${sid(submission.courseId)}`,
        } as any);
      } catch (err) {
        console.error('[gradeExamAnswers] notification failed:', err);
      }
      return true;
    },

    /** Stores a student's lesson-quiz answers so staff can review them. Answers are browser-reported. */
    recordQuizAttempt: async (
      _: any,
      { courseId, lessonId, answers, timeTaken }: { courseId: string; lessonId: string; answers: any[]; timeTaken?: number },
      context: any
    ) => {
      if (!context.user) throw new Error('Not authenticated');
      if (!mongoose.Types.ObjectId.isValid(courseId)) throw new Error('Invalid course ID');
      const course: any = await Course.findById(courseId).select('studentsEnrolled').lean();
      if (!course) throw new Error('Course not found');
      const enrolled = (course.studentsEnrolled || []).some((id: any) => sid(id) === String(context.user.id));
      if (!enrolled) throw new Error('You are not enrolled in this course');

      const clip = (v: any, max: number) => String(v ?? '').slice(0, max);
      const idx = (v: any) => (Number.isInteger(v) && v >= 0 && v < 50 ? v : undefined);
      const cleaned = (answers || []).slice(0, 100).map((a) => ({
        questionIndex: Math.max(0, Math.min(999, Math.floor(Number(a.questionIndex) || 0))),
        questionText: clip(a.questionText, 2000),
        options: (a.options || []).slice(0, 20).map((o: any) => clip(o, 500)),
        selectedIndex: idx(a.selectedIndex),
        correctIndex: idx(a.correctIndex),
        isCorrect: !!a.isCorrect,
        matching: !!a.matching,
      }));
      if (cleaned.length === 0) return false;

      const correct = cleaned.filter((a) => a.isCorrect).length;
      await QuizAttempt.create({
        userId: context.user.id,
        courseId,
        lessonId: clip(lessonId, 64),
        answers: cleaned,
        correct,
        total: cleaned.length,
        percent: Math.round((correct / cleaned.length) * 100),
        timeTaken: timeTaken == null ? undefined : Math.max(0, Math.min(86400, Math.floor(Number(timeTaken) || 0))),
      });
      return true;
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
