export {
  CoordinatorAcademicOverview,
  InstructorDashboard,
  StudentCoursesPanel,
  StudentDashboard,
} from './features/workspace/components';
export {
  RosterCsvImportDialog,
  RosterCsvImportPanel,
} from './features/workspace/roster-import';
export { AcademicCatalogDashboard } from './features/catalog/components';
export type { CatalogResource } from './features/catalog/api';
export { CoordinatorPublicationsManager } from './features/catalog/publications-manager';
export {
  buildPublishIdempotencyKey,
  getCalculationRuns,
  getProgramPublications,
  parsePublicationConflict,
  publishCalculationRun,
  resolvePublicationFreshness,
  runProgramCalculation,
} from './features/catalog/publications-api';
export type {
  CalculationRun,
  GovernancePublication,
  PublicationAudience,
  PublicationConflictInfo,
  PublicationFreshness,
  PublishRunPayload,
} from './features/catalog/publications-api';
export {
  CoordinatorApprovalsPanel,
  validateCoursePoRelevanceWeight,
} from './features/syllabus/coordinator-approvals';
export type { RelevanceWeightValidation } from './features/syllabus/coordinator-approvals';
export {
  CoordinatorPOSetManager,
  resolvePoSetLifecycle,
} from './features/syllabus/coordinator-po-sets';
export type { PoSetLifecycleState } from './features/syllabus/coordinator-po-sets';
export {
  InstructorGradebook,
  StudentGradeSummary,
} from './features/gradebook/components';
export {
  getApprovedAssessments,
  getGradeBatches,
  getGradeHistory,
  getGrades,
  getReleasedStudentGrades,
} from './features/gradebook/api';
export type {
  ApprovedAssessment,
  GradeBatch,
  GradeHistoryEntry,
  GradeRecord,
  GradeState,
} from './features/gradebook/api';
export {
  getCoordinatorWorkspace,
  getInstructorWorkspace,
  getStudentWorkspace,
} from './features/workspace/api';
export type {
  CoordinatorWorkspace,
  InstructorOffering,
  StudentCourse,
} from './features/workspace/api';
export {
  InstructorHome,
  InstructorCourses,
} from './features/workspace/instructor-home';
export { InstructorStudents } from './features/workspace/instructor-students';
export type {
  InstructorHomeData,
  InstructorCourseRow,
  InstructorAction,
} from './features/workspace/instructor-home-api';
export { CoordinatorCommandCenter } from './features/coordinator/command-center';
export { CoordinatorOutcomeMap } from './features/coordinator/outcome-map-view';
export { CoordinatorCourseDirectory } from './features/coordinator/course-directory';
export type { CoordinatorScope } from './features/coordinator/api';
export { InstructorCourseWorkspace } from './features/workspace/course/course-workspace';
export { StudentOutcomeMap } from './features/outcome-map/student-outcome-map';
export type { StudentMapOutcome } from './features/outcome-map/student-graph';
