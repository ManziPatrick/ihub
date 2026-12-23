import mongoose, { Schema, Document } from 'mongoose';

export interface ICourseFeedbackReply {
    _id: mongoose.Types.ObjectId;
    authorId: mongoose.Types.ObjectId;
    authorRole: 'student' | 'staff';
    body: string;
    createdAt: Date;
}

export interface ICourseFeedback extends Document {
    courseId: mongoose.Types.ObjectId;
    studentId: mongoose.Types.ObjectId;
    authorId: mongoose.Types.ObjectId;
    /** Set when one message was sent to every student of a course (each student still gets their own private thread). */
    batchId?: string;
    /** Sanitised HTML (rich text, images, links, embedded video). */
    body: string;
    replies: ICourseFeedbackReply[];
    /** When the student closed the message. Hidden from the course page but kept in their history. */
    dismissedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const ReplySchema = new Schema({
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorRole: { type: String, enum: ['student', 'staff'], required: true },
    body: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
});

const CourseFeedbackSchema = new Schema(
    {
        courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
        studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        batchId: { type: String },
        body: { type: String, required: true },
        replies: [ReplySchema],
        dismissedAt: { type: Date },
    },
    { timestamps: true }
);

CourseFeedbackSchema.index({ courseId: 1, studentId: 1, createdAt: -1 });
CourseFeedbackSchema.index({ batchId: 1 });

export const CourseFeedback = mongoose.model<ICourseFeedback>('CourseFeedback', CourseFeedbackSchema);
