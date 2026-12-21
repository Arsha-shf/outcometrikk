export {
  AdminOverview,
  AdminPeopleAccess,
  AdminOfferings,
  AdminAuditLog,
  type AdminOverviewProps,
} from './features/administration/components';
export { InstitutionWorkspaceSwitcher } from './features/administration/institution-switcher';
export type { OfferingRef } from './features/administration/quick-actions';
export { UsersAccessAdmin } from './features/administration/users-page';
export { buildAdminRoleNav } from './features/session/admin-navigation';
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
