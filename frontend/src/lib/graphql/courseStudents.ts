import { gql } from "@apollo/client";

const USER_FIELDS = `id username fullName email avatar phone`;

export const COURSE_STUDENTS_OVERVIEW = gql`
  query CourseStudentsOverview($courseId: ID!) {
    courseStudentsOverview(courseId: $courseId) {
      courseId
      courseTitle
      totalLessons
      passingScore
      items {
        user { ${USER_FIELDS} }
        enrolledAt
        status
        progress
        completedLessons
        totalLessons
        timeSpent
        lastAccessed
        examsTaken
        examAverage
        flaggedExams
        violations
        pasteCount
      }
    }
  }
`;

export const COURSE_STUDENT_DETAIL = gql`
  query CourseStudentDetail($courseId: ID!, $userId: ID!) {
    courseStudentDetail(courseId: $courseId, userId: $userId) {
      user { ${USER_FIELDS} }
      courseId
      courseTitle
      passingScore
      enrolledAt
      status
      progress
      completedLessons
      totalLessons
      totalTimeSpent
      lastAccessed
      lessons {
        lessonId
        moduleTitle
        title
        type
        completed
        timeSpent
        visits
        lastAccessed
        hasExam
      }
      exams {
        id
        lessonId
        lessonTitle
        moduleTitle
        kind
        grade
        totalScore
        maxScore
        passed
        status
        timeTaken
        timeLimit
        submittedAt
        content
        feedback
        flagged
        flagReasons
        integrity {
          tabSwitches
          fullscreenExits
          pasteCount
          copyCount
          cutCount
          pastedChars
          autoSubmitted
          events { type at page chars }
        }
        answers {
          questionId
          questionText
          questionType
          options
          studentAnswer
          correctAnswer
          isCorrect
          score
          maxScore
          aiFeedback
        }
      }
      quizAttempts {
        id
        lessonId
        lessonTitle
        moduleTitle
        correct
        total
        percent
        timeTaken
        submittedAt
        answers {
          questionIndex
          questionText
          options
          selectedAnswer
          correctAnswer
          isCorrect
          matching
        }
      }
    }
  }
`;

export const GRADE_EXAM_ANSWERS = gql`
  mutation GradeExamAnswers($submissionId: ID!, $marks: [ExamMarkInput!]!, $feedback: String) {
    gradeExamAnswers(submissionId: $submissionId, marks: $marks, feedback: $feedback)
  }
`;

export const RECORD_QUIZ_ATTEMPT = gql`
  mutation RecordQuizAttempt($courseId: ID!, $lessonId: String!, $answers: [QuizAnswerInput!]!, $timeTaken: Int) {
    recordQuizAttempt(courseId: $courseId, lessonId: $lessonId, answers: $answers, timeTaken: $timeTaken)
  }
`;
