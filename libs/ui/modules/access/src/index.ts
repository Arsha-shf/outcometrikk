export {
  SignIn,
  SessionMenu,
  useSession,
  type SignInProps,
} from './features/session/components';
export {
  defaultDashboard,
  errorMessage,
  getSession,
  signIn,
  signOut,
} from './features/session/api';
export type { Session, Scope, User } from './features/session/api';
export {
  DEMO_PERSONAS,
  isDemoPersonasEnabled,
  getDemoPersonaPassword,
  validateSignInFields,
  type DemoPersona,
  type DemoPersonaEnv,
  type SignInValidationErrors,
} from './features/session/personas';
export {
  hasWorkspaceAccess,
  getUnauthorizedRedirect,
  resolvePostLoginRedirect,
  isSafeInternalPath,
  formatShellUser,
  type WorkspaceRole,
} from './features/session/role-access';
export {
  RoleWorkspaceShell,
  type RoleWorkspaceShellProps,
} from './features/session/role-shell';
export {
  AdminOverview,
  AdminPeopleAccess,
  AdminOfferings,
  AdminActivity,
} from './features/administration/components';
export { CoordinatorDashboard } from './features/coordinator/components';
export { RoleField, type RoleFieldProps } from './features/forms';
export {
  InstitutionsStoreProvider,
  useInstitutionsStore,
  useSelectedInstitution,
  type InstitutionsStoreState,
} from './features/institutions';
export {
  StatsStoreProvider,
  useStatsStore,
  useInstitutionDashboard,
  type StatsStoreState,
} from './features/stats';
