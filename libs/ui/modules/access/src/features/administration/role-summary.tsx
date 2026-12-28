import { Badge } from '@outcometrik/ui';
import type { Dashboard } from './types';

const VISIBLE_SCOPES = 3;

/** One line per role, however many offerings it covers. The full list is under Manage access. */
export function RoleSummary({
  user,
  data,
}: {
  user: Dashboard['users'][number];
  data: Pick<Dashboard, 'roles' | 'scopes'>;
}) {
  const byRole = new Map<string, string[]>();
  for (const { role_id, scope_id } of user.roles) {
    const role =
      data.roles.find((item) => item.slug === role_id)?.name ?? role_id ?? '';
    const scope = data.scopes.find((item) => item.id === scope_id)?.label;
    byRole.set(role, [...(byRole.get(role) ?? []), ...(scope ? [scope] : [])]);
  }
  if (byRole.size === 0 && user.grants.length === 0)
    return (
      <span className="text-xs text-muted-foreground">No access assigned</span>
    );
  return (
    <div className="flex flex-col gap-1.5">
      {[...byRole].map(([role, scopes]) => {
        const hidden = scopes.length - VISIBLE_SCOPES;
        return (
          <div key={role} className="flex items-center gap-2">
            <Badge variant="secondary">{role}</Badge>
            <span
              className="text-xs text-muted-foreground"
              title={scopes.join(', ')}
            >
              {scopes.slice(0, VISIBLE_SCOPES).join(', ')}
              {hidden > 0 && ` and ${hidden} more`}
            </span>
          </div>
        );
      })}
      {user.grants.length > 0 && (
        <span className="text-xs text-muted-foreground">
          {user.grants.length} direct{' '}
          {user.grants.length === 1 ? 'grant' : 'grants'}
        </span>
      )}
    </div>
  );
}
