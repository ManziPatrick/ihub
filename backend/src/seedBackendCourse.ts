import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from './config/db';
import { Course } from './models/Course';
import { User } from './models/User';
import { v2 as cloudinary } from 'cloudinary';
import { ART, BACKEND_COURSE, BACKEND_COURSE_TITLE } from './seed/data/backend-course';

dotenv.config();

function catalogModels() {
  const conn = mongoose.connection;
  if (conn.name === 'bootskillsdb') {
    return { CourseModel: Course, UserModel: User };
  }
  const alt = conn.useDb('bootskillsdb', { useCache: true });
  return {
    CourseModel: (alt.models.Course as typeof Course) || alt.model('Course', Course.schema),
    UserModel: (alt.models.User as typeof User) || alt.model('User', User.schema),
  };
}

async function uploadArt() {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    console.warn('[BackendCourse] Cloudinary env missing; illustrations were not uploaded.');
    return;
  }
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  // Cloudinary rejects signatures from a skewed local clock, so sign with its server time.
  let timestamp: number | undefined;
  try {
    const head = await fetch('https://api.cloudinary.com', { method: 'HEAD' });
    const date = head.headers.get('date');
    if (date) timestamp = Math.floor(new Date(date).getTime() / 1000);
  } catch {
    /* fall back to local clock */
  }
  let done = 0;
  for (const [slug, svg] of Object.entries(ART)) {
    const dataUri = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    await cloudinary.uploader.upload(dataUri, {
      folder: 'bootskills/courses/backend',
      public_id: slug,
      overwrite: true,
      resource_type: 'image',
      ...(timestamp ? { timestamp } : {}),
    } as any);
    done++;
  }
  console.log(`uploaded ${done} illustrations to Cloudinary`);
}

export async function ensureBackendCourse() {
  await uploadArt();
  const { CourseModel, UserModel } = catalogModels();
  const instructor =
    (await UserModel.findOne({ role: 'super_admin', isDeleted: { $ne: true } })) ||
    (await UserModel.findOne({ role: 'admin', isDeleted: { $ne: true } }));
  if (!instructor) {
    console.warn('[BackendCourse] No admin/super_admin user found; skipping.');
    return;
  }

  const modules = BACKEND_COURSE.modules.map((mod, modIndex) => ({
    title: mod.title,
    description: mod.description,
    order: modIndex + 1,
    hoursAllocated: mod.hoursAllocated,
    learningOutcome: mod.learningOutcome,
    lessons: mod.lessons.map((lesson, lessonIndex) => ({
      title: lesson.title,
      content: lesson.content,
      duration: lesson.duration,
      type: lesson.type,
      order: lessonIndex + 1,
      videoUrl: lesson.videoUrl,
      videoTitle: lesson.videoTitle,
      quizQuestions: lesson.quizQuestions || [],
      quizConfig: lesson.quizQuestions?.length
        ? { quizType: 'exercise', questionsPerPage: 1, timeLimit: 0, disableRightClick: false }
        : undefined,
      isAssignment: lesson.isAssignment || lesson.type === 'assignment',
      requiredAssignment: lesson.requiredAssignment || lesson.type === 'assignment',
      assignmentDescription: lesson.assignmentDescription,
      assignmentDeliverables: lesson.assignmentDeliverables || [],
      assignmentQuestions: lesson.assignmentQuestions || [],
      assignmentConfig: lesson.assignmentConfig,
      aiGradingGuide: lesson.aiGradingGuide || '',
      resources: [
        ...(lesson.videoUrl
          ? [{ title: lesson.videoTitle || 'Video', url: lesson.videoUrl, type: 'video' as const }]
          : []),
      ],
    })),
  }));

  const totalLessons = modules.reduce((sum, mod) => sum + mod.lessons.length, 0);

  const payload = {
    title: BACKEND_COURSE.title,
    description: BACKEND_COURSE.description,
    thumbnail: BACKEND_COURSE.thumbnail,
    instructor: instructor._id,
    createdBy: instructor._id,
    price: 0,
    level: 'Beginner' as const,
    category: BACKEND_COURSE.category,
    status: 'published' as const,
    isDeleted: false,
    isFeatured: false,
    enrollmentMode: 'direct' as const,
    allowedDeliveryModes: ['online'],
    school: 'Bootskills',
    sequentialLock: true,
    passingScore: 70,
    modules,
    modulesCount: modules.length,
    totalLessonsCount: totalLessons,
  };

  const existing = await CourseModel.findOne({ title: BACKEND_COURSE_TITLE });
  if (existing) {
    await CourseModel.updateOne({ _id: existing._id }, { $set: payload as any });
    console.log(`updated: ${BACKEND_COURSE_TITLE} (${modules.length} modules, ${totalLessons} lessons)`);
  } else {
    await CourseModel.create(payload as any);
    console.log(`created: ${BACKEND_COURSE_TITLE} (${modules.length} modules, ${totalLessons} lessons)`);
  }
}

async function run() {
  await connectDB();
  await ensureBackendCourse();
  console.log('Backend course ready.');
  process.exit(0);
}

if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
