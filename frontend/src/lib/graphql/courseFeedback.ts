import { gql } from "@apollo/client";

const FEEDBACK_FIELDS = `
  id
  courseId
  courseTitle
  body
  batchId
  dismissed
  createdAt
  student { id username fullName avatar role }
  author { id username fullName avatar role }
  replies {
    id
    authorRole
    body
    createdAt
    author { id username fullName avatar role }
  }
`;

export const MY_COURSE_FEEDBACK = gql`
  query MyCourseFeedback($courseId: ID!, $includeDismissed: Boolean) {
    myCourseFeedback(courseId: $courseId, includeDismissed: $includeDismissed) { ${FEEDBACK_FIELDS} }
  }
`;

export const COURSE_FEEDBACK_FOR_STUDENT = gql`
  query CourseFeedbackForStudent($courseId: ID!, $studentId: ID!) {
    courseFeedbackForStudent(courseId: $courseId, studentId: $studentId) { ${FEEDBACK_FIELDS} }
  }
`;

export const GIVE_COURSE_FEEDBACK = gql`
  mutation GiveCourseFeedback($courseId: ID!, $studentId: ID, $body: String!) {
    giveCourseFeedback(courseId: $courseId, studentId: $studentId, body: $body) { sent batchId }
  }
`;

export const REPLY_TO_COURSE_FEEDBACK = gql`
  mutation ReplyToCourseFeedback($feedbackId: ID!, $body: String!) {
    replyToCourseFeedback(feedbackId: $feedbackId, body: $body) { ${FEEDBACK_FIELDS} }
  }
`;

export const DISMISS_COURSE_FEEDBACK = gql`
  mutation DismissCourseFeedback($feedbackId: ID!, $dismissed: Boolean) {
    dismissCourseFeedback(feedbackId: $feedbackId, dismissed: $dismissed) { ${FEEDBACK_FIELDS} }
  }
`;

export const UPLOAD_FEEDBACK_FILE = gql`
  mutation UploadFeedbackFile($file: Upload!, $folder: String, $resourceType: String) {
    singleUpload(file: $file, folder: $folder, resourceType: $resourceType) {
      url
    }
  }
`;
