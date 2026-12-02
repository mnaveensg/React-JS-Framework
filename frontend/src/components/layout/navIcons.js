import {
  Building2,
  LayoutDashboard,
  LayoutList,
  Link2,
  ScrollText,
  ShieldCheck,
  ShieldEllipsis,
  Users,
} from 'lucide-react';

/** Menu icon per screen key. A new screen only needs a key in the database and an entry here. */
export const NAV_ICONS = {
  dashboard: LayoutDashboard,
  overview: LayoutList,
  users: Users,
  roles: ShieldCheck,
  departments: Building2,
  'role-departments': Link2,
  'screen-access': ShieldEllipsis,
  'audit-logs': ScrollText,
};
