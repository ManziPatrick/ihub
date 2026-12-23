import mongoose, { Schema, Document } from 'mongoose';

export interface IQuizAttemptAnswer {
    questionIndex: number;
    questionText: string;
    options: string[];
    selectedIndex?: number | null;
    correctIndex?: number | null;
    isCorrect: boolean;
    /** Matching questions have no single answer; they are awarded for reviewing. */
    matching?: boolean;
}

export interface IQuizAttempt extends Document {
    userId: mongoose.Types.ObjectId;
    courseId: mongoose.Types.ObjectId;
    lessonId: string;
    answers: IQuizAttemptAnswer[];
    correct: number;
    total: number;
    percent: number;
    /** Seconds from the first question to the last answer (browser-reported). */
    timeTaken?: number;
    createdAt: Date;
}

const AnswerSchema = new Schema(
    {
        questionIndex: { type: Number, required: true },
        questionText: { type: String, default: '' },
        options: { type: [String], default: [] },
        selectedIndex: { type: Number },
        correctIndex: { type: Number },
        isCorrect: { type: Boolean, default: false },
        matching: { type: Boolean, default: false },
    },
    { _id: false }
);

const QuizAttemptSchema = new Schema(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
        lessonId: { type: String, required: true },
        answers: { type: [AnswerSchema], default: [] },
        correct: { type: Number, default: 0 },
        total: { type: Number, default: 0 },
        percent: { type: Number, default: 0 },
        timeTaken: { type: Number },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

QuizAttemptSchema.index({ courseId: 1, userId: 1, createdAt: -1 });

export const QuizAttempt = mongoose.model<IQuizAttempt>('QuizAttempt', QuizAttemptSchema);
