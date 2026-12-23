export const courseStudentsTypeDefs = `#graphql
  # ── Exam behaviour signals (copy / paste / tab switches) ──────────────────
  type ExamIntegrityEvent {
    type: String!
    at: Int
    page: Int
    chars: Int
  }

  type ExamIntegrity {
    tabSwitches: Int!
    fullscreenExits: Int!
    pasteCount: Int!
    copyCount: Int!
    cutCount: Int!
    pastedChars: Int!
    autoSubmitted: Boolean!
    events: [ExamIntegrityEvent!]!
  }

  input ExamIntegrityEventInput {
    type: String!
    at: Int
    page: Int
    chars: Int
  }

  input ExamIntegrityInput {
    tabSwitches: Int
    fullscreenExits: Int
    pasteCount: Int
    copyCount: Int
    cutCount: Int
    pastedChars: Int
    autoSubmitted: Boolean
    events: [ExamIntegrityEventInput!]
  }

  extend type AssignmentSubmission {
    integrity: ExamIntegrity
  }

  # ── Per-course student management ─────────────────────────────────────────
  type CourseStudentRow {
    user: User!
    enrolledAt: String
    status: String!
    progress: Int!
    completedLessons: Int!
    totalLessons: Int!
    timeSpent: Int!
    lastAccessed: String
    examsTaken: Int!
    examAverage: Int
    flaggedExams: Int!
    violations: Int!
    pasteCount: Int!
  }

  type CourseStudentsOverview {
    courseId: ID!
    courseTitle: String!
    totalLessons: Int!
    passingScore: Int!
    items: [CourseStudentRow!]!
  }

  type StudentLessonProgress {
    lessonId: String!
    moduleTitle: String!
    title: String!
    type: String
    completed: Boolean!
    timeSpent: Int!
    visits: Int!
    lastAccessed: String
    hasExam: Boolean!
  }

  type StudentExamAnswer {
    questionId: String!
    questionText: String
    questionType: String
    options: [String!]
    studentAnswer: String
    correctAnswer: String
    isCorrect: Boolean
    score: Int
    maxScore: Int
    aiFeedback: String
  }

  type StudentExamAttempt {
    id: ID!
    lessonId: String!
    lessonTitle: String
    moduleTitle: String
    kind: String!
    grade: Int
    totalScore: Int
    maxScore: Int
    passed: Boolean
    status: String!
    timeTaken: Int
    timeLimit: Int
    submittedAt: String!
    content: String
    feedback: String
    integrity: ExamIntegrity
    flagged: Boolean!
    flagReasons: [String!]!
    answers: [StudentExamAnswer!]!
  }

  type CourseStudentDetail {
    user: User!
    courseId: ID!
    courseTitle: String!
    passingScore: Int!
    enrolledAt: String
    status: String!
    progress: Int!
    completedLessons: Int!
    totalLessons: Int!
    totalTimeSpent: Int!
    lastAccessed: String
    lessons: [StudentLessonProgress!]!
    exams: [StudentExamAttempt!]!
    quizAttempts: [StudentQuizAttempt!]!
  }

  type StudentQuizAnswer {
    questionIndex: Int!
    questionText: String
    options: [String!]!
    selectedAnswer: String
    correctAnswer: String
    isCorrect: Boolean!
    matching: Boolean!
  }

  type StudentQuizAttempt {
    id: ID!
    lessonId: String!
    lessonTitle: String
    moduleTitle: String
    correct: Int!
    total: Int!
    percent: Int!
    timeTaken: Int
    submittedAt: String!
    answers: [StudentQuizAnswer!]!
  }

  input QuizAnswerInput {
    questionIndex: Int!
    questionText: String
    options: [String!]
    selectedIndex: Int
    correctIndex: Int
    isCorrect: Boolean!
    matching: Boolean
  }

  extend type Query {
    courseStudentsOverview(courseId: ID!): CourseStudentsOverview!
    courseStudentDetail(courseId: ID!, userId: ID!): CourseStudentDetail!
  }

  input ExamMarkInput {
    questionId: ID!
    score: Int!
  }

  extend type Mutation {
    "Lets the course owner or an admin set the mark for each exam question. Recalculates the grade."
    gradeExamAnswers(submissionId: ID!, marks: [ExamMarkInput!]!, feedback: String): Boolean!
    recordQuizAttempt(courseId: ID!, lessonId: String!, answers: [QuizAnswerInput!]!, timeTaken: Int): Boolean!
  }
`;
