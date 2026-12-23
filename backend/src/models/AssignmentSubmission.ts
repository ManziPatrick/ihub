import mongoose, { Schema, Document } from 'mongoose';

export interface IAssignmentSubmission extends Document {
    userId: mongoose.Types.ObjectId;
    courseId: mongoose.Types.ObjectId;
    lessonId: string;
    content: string;
    status: 'pending' | 'reviewed' | 'revision_requested' | 'approved' | 'failed';
    grade?: number;
    feedback?: string;
    answers: Array<{
        questionId: string;
        answerText: string;
        score: number;
        aiFeedback?: string;
    }>;
    totalScore?: number;
    timeTaken?: number;
    /** Exam behaviour signals reported by the browser while the student sat the exam. */
    integrity?: {
        tabSwitches: number;
        fullscreenExits: number;
        pasteCount: number;
        copyCount: number;
        cutCount: number;
        pastedChars: number;
        autoSubmitted: boolean;
        events: Array<{ type: string; at?: number; page?: number; chars?: number }>;
    };
    createdAt: Date;
    updatedAt: Date;
}

const AssignmentSubmissionSchema: Schema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
        lessonId: { type: String, required: true },
        content: { type: String, required: false },
        status: {
            type: String,
            enum: ['pending', 'reviewed', 'revision_requested', 'approved', 'failed'],
            default: 'pending'
        },
        grade: { type: Number },
        feedback: { type: String },
        answers: [{
            questionId: { type: String },
            answerText: { type: String },
            score: { type: Number },
            aiFeedback: { type: String }
        }],
        totalScore: { type: Number },
        timeTaken: { type: Number },
        integrity: {
            type: new Schema({
                tabSwitches: { type: Number, default: 0 },
                fullscreenExits: { type: Number, default: 0 },
                pasteCount: { type: Number, default: 0 },
                copyCount: { type: Number, default: 0 },
                cutCount: { type: Number, default: 0 },
                pastedChars: { type: Number, default: 0 },
                autoSubmitted: { type: Boolean, default: false },
                events: [{
                    type: { type: String },
                    at: { type: Number },
                    page: { type: Number },
                    chars: { type: Number },
                    _id: false,
                }],
            }, { _id: false }),
            required: false,
        },
    },
    { timestamps: true }
);

// Index for quick lookups
AssignmentSubmissionSchema.index({ userId: 1, courseId: 1, lessonId: 1 });

export const AssignmentSubmission = mongoose.model<IAssignmentSubmission>('AssignmentSubmission', AssignmentSubmissionSchema);
