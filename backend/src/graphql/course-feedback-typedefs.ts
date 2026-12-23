export const courseFeedbackTypeDefs = `#graphql
  type CourseFeedbackReply {
    id: ID!
    author: User!
    authorRole: String!
    body: String!
    createdAt: String!
  }

  type CourseFeedback {
    id: ID!
    courseId: ID!
    courseTitle: String
    student: User!
    author: User!
    body: String!
    batchId: String
    dismissed: Boolean!
    createdAt: String!
    replies: [CourseFeedbackReply!]!
  }

  type GiveFeedbackResult {
    sent: Int!
    batchId: String
  }

  extend type Query {
    "Feedback the signed-in student received for a course (closed ones only when includeDismissed is true)."
    myCourseFeedback(courseId: ID!, includeDismissed: Boolean): [CourseFeedback!]!
    "Full feedback thread between the course team and one student (course team, or that student)."
    courseFeedbackForStudent(courseId: ID!, studentId: ID!): [CourseFeedback!]!
  }

  extend type Mutation {
    "Send feedback to one student, or to every enrolled student when studentId is omitted."
    giveCourseFeedback(courseId: ID!, studentId: ID, body: String!): GiveFeedbackResult!
    replyToCourseFeedback(feedbackId: ID!, body: String!): CourseFeedback!
    "Student closes (or re-opens) a feedback message on their course page."
    dismissCourseFeedback(feedbackId: ID!, dismissed: Boolean): CourseFeedback!
  }
`;
