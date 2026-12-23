import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import { User } from '../models/User';
import { Course } from '../models/Course';
import { CourseFeedback } from '../models/CourseFeedback';
import { sendNotification } from '../services/notification.service';
import { sanitizeRichText } from '../services/html-sanitize';
import { assertCanManageCourse } from './course-students-resolvers';

const sid = (v: any) => (v == null ? '' : String(v));
const iso = (d: any) => (d ? new Date(d).toISOString() : new Date().toISOString());
const USER_SELECT = 'username fullName email avatar role';

const studentCoursePath = (courseId: string) => `/portal/student/courses/${courseId}`;
const staffThreadPath = (courseId: string, studentId: string) => `/portal/course-students/${courseId}/${studentId}?tab=feedback`;

const asUser = (u: any) => (u ? { ...u, id: sid(u._id || u.id) } : null);

function mapReply(r: any, users: Map<string, any>) {
  return {
    id: sid(r._id),
    author: users.get(sid(r.authorId)) || { id: sid(r.authorId), username: 'Former user', role: 'student' },
    authorRole: r.authorRole,
    body: r.body,
    createdAt: iso(r.createdAt),
  };
}

/** Turn feedback documents into GraphQL objects, loading every user and course title in two queries. */
async function hydrate(docs: any[]) {
  const userIds = new Set<string>();
  const courseIds = new Set<string>();
  docs.forEach((d) => {
    userIds.add(sid(d.studentId));
    userIds.add(sid(d.authorId));
    courseIds.add(sid(d.courseId));
    (d.replies || []).forEach((r: any) => userIds.add(sid(r.authorId)));
  });
  const [users, courses] = await Promise.all([
    User.find({ _id: { $in: [...userIds] } }).select(USER_SELECT).lean(),
    Course.find({ _id: { $in: [...courseIds] } }).select('title').lean(),
  ]);
  const userMap = new Map<string, any>((users as any[]).map((u) => [sid(u._id), asUser(u)]));
  const courseMap = new Map<string, string>((courses as any[]).map((c) => [sid(c._id), c.title]));
  const ghost = (id: string) => userMap.get(id) || { id, username: 'Former user', role: 'student' };

  return docs.map((d) => ({
    id: sid(d._id),
    courseId: sid(d.courseId),
    courseTitle: courseMap.get(sid(d.courseId)) || null,
    student: ghost(sid(d.studentId)),
    author: ghost(sid(d.authorId)),
    body: d.body,
    batchId: d.batchId || null,
    dismissed: !!d.dismissedAt,
    createdAt: iso(d.createdAt),
    replies: (d.replies || []).map((r: any) => mapReply(r, userMap)),
  }));
}

function requireAuth(context: any) {
  if (!context.user) throw new Error('Not authenticated');
  return context.user;
}

function snippet(text: string, n = 140) {
  return text.length > n ? `${text.slice(0, n - 1)}…` : text || 'Sent you a message';
}

/** Run an async task per item, a few at a time (keeps a 500-student broadcast from opening 500 sockets at once). */
async function inChunks<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

export const courseFeedbackResolvers = {
  Query: {
    myCourseFeedback: async (_: any, { courseId, includeDismissed }: { courseId: string; includeDismissed?: boolean }, context: any) => {
      const user = requireAuth(context);
      if (!mongoose.Types.ObjectId.isValid(courseId)) throw new Error('Invalid course ID');
      const filter: any = { courseId, studentId: user.id };
      if (!includeDismissed) filter.dismissedAt = { $exists: false };
      const docs = await CourseFeedback.find(filter).sort({ createdAt: -1 }).limit(100).lean();
      return hydrate(docs);
    },

    courseFeedbackForStudent: async (_: any, { courseId, studentId }: { courseId: string; studentId: string }, context: any) => {
      const user = requireAuth(context);
      if (!mongoose.Types.ObjectId.isValid(courseId) || !mongoose.Types.ObjectId.isValid(studentId)) throw new Error('Invalid ID');
      if (sid(user.id) !== studentId) {
        const course: any = await Course.findById(courseId).select('instructor').lean();
        if (!course) throw new Error('Course not found');
        assertCanManageCourse(context, course);
      }
      const docs = await CourseFeedback.find({ courseId, studentId }).sort({ createdAt: -1 }).limit(200).lean();
      return hydrate(docs);
    },
  },

  Mutation: {
    giveCourseFeedback: async (_: any, { courseId, studentId, body }: { courseId: string; studentId?: string; body: string }, context: any) => {
      const user = requireAuth(context);
      if (!mongoose.Types.ObjectId.isValid(courseId)) throw new Error('Invalid course ID');
      const course: any = await Course.findById(courseId).select('title instructor studentsEnrolled').lean();
      if (!course) throw new Error('Course not found');
      assertCanManageCourse(context, course);

      const clean = sanitizeRichText(body);
      if (!clean.text && !clean.hasMedia) throw new Error('Feedback cannot be empty');

      const enrolled: string[] = (course.studentsEnrolled || []).map(sid);
      let targets: string[];
      if (studentId) {
        if (!mongoose.Types.ObjectId.isValid(studentId)) throw new Error('Invalid student ID');
        if (!enrolled.includes(studentId)) throw new Error('That student is not enrolled in this course');
        targets = [studentId];
      } else {
        targets = enrolled;
        if (targets.length === 0) throw new Error('No students are enrolled in this course yet');
      }

      const batchId = targets.length > 1 ? randomUUID() : undefined;
      await CourseFeedback.insertMany(
        targets.map((sId) => ({ courseId, studentId: sId, authorId: user.id, batchId, body: clean.html, replies: [] }))
      );

      // Notify every student (bell + live push). Failures must not undo the saved feedback.
      await inChunks(targets, 20, (sId) =>
        sendNotification(sId, {
          type: 'course_feedback',
          title: `New feedback on ${course.title}`,
          message: snippet(clean.text),
          link: studentCoursePath(courseId),
        }).catch(() => null)
      );

      return { sent: targets.length, batchId: batchId || null };
    },

    replyToCourseFeedback: async (_: any, { feedbackId, body }: { feedbackId: string; body: string }, context: any) => {
      const user = requireAuth(context);
      if (!mongoose.Types.ObjectId.isValid(feedbackId)) throw new Error('Invalid feedback ID');
      const fb: any = await CourseFeedback.findById(feedbackId);
      if (!fb) throw new Error('Feedback not found');
      const course: any = await Course.findById(fb.courseId).select('title instructor').lean();
      if (!course) throw new Error('Course not found');

      const isStudent = sid(fb.studentId) === sid(user.id);
      if (!isStudent) assertCanManageCourse(context, course); // otherwise must be the course team

      const clean = sanitizeRichText(body);
      if (!clean.text && !clean.hasMedia) throw new Error('Reply cannot be empty');

      fb.replies.push({ authorId: user.id, authorRole: isStudent ? 'student' : 'staff', body: clean.html, createdAt: new Date() });
      if (isStudent) fb.dismissedAt = undefined; // a new student reply re-opens the thread for them
      await fb.save();

      if (isStudent) {
        const recipients = new Set<string>([sid(fb.authorId), sid(course.instructor)]);
        recipients.delete(sid(user.id));
        const name = user.fullName || user.username || 'A student';
        await inChunks([...recipients], 5, (rid) =>
          sendNotification(rid, {
            type: 'course_feedback_reply',
            title: `${name} replied on ${course.title}`,
            message: snippet(clean.text),
            link: staffThreadPath(sid(fb.courseId), sid(fb.studentId)),
          }).catch(() => null)
        );
      } else {
        await sendNotification(sid(fb.studentId), {
          type: 'course_feedback_reply',
          title: `New reply on ${course.title}`,
          message: snippet(clean.text),
          link: studentCoursePath(sid(fb.courseId)),
        }).catch(() => null);
      }

      return (await hydrate([fb.toObject()]))[0];
    },

    dismissCourseFeedback: async (_: any, { feedbackId, dismissed }: { feedbackId: string; dismissed?: boolean }, context: any) => {
      const user = requireAuth(context);
      if (!mongoose.Types.ObjectId.isValid(feedbackId)) throw new Error('Invalid feedback ID');
      const fb: any = await CourseFeedback.findById(feedbackId);
      if (!fb) throw new Error('Feedback not found');
      if (sid(fb.studentId) !== sid(user.id)) throw new Error('Only the student who received this feedback can close it');
      fb.dismissedAt = dismissed === false ? undefined : new Date();
      await fb.save();
      return (await hydrate([fb.toObject()]))[0];
    },
  },
};
