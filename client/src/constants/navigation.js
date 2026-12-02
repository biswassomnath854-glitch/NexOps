import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Activity,
  Users2,
  BarChart3,
  Bell,
  Users,
  Building2,
  Landmark,
  Settings,
} from 'lucide-react'
import { ROUTES } from './routes.js'
import { ROLES } from './roles.js'

export const MANAGEMENT_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.MANAGER,
  ROLES.TEAM_LEAD,
]

export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN]

export const INTERNAL_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.MANAGER,
  ROLES.TEAM_LEAD,
  ROLES.EMPLOYEE,
  ROLES.VIEWER,
]

export const NAVIGATION_SECTIONS = [
  {
    title: 'WORKSPACE',
    allowedRoles: INTERNAL_ROLES,
    items: [
      { name: 'Overview', to: ROUTES.DASHBOARD, icon: LayoutDashboard, end: true },
      { name: 'Tasks', to: ROUTES.TASKS, icon: CheckSquare },
      { name: 'Projects', to: ROUTES.PROJECTS, icon: FolderKanban },
      { name: 'Project Health', to: ROUTES.PROJECT_HEALTH, icon: Activity },
    ],
  },
  {
    title: 'INSIGHTS',
    allowedRoles: INTERNAL_ROLES,
    items: [
      {
        name: 'Workload',
        to: ROUTES.WORKLOAD,
        icon: Users2,
        allowedRoles: MANAGEMENT_ROLES,
      },
      {
        name: 'Analytics',
        to: ROUTES.ANALYTICS,
        icon: BarChart3,
        allowedRoles: MANAGEMENT_ROLES,
      },
      { name: 'Notifications', to: ROUTES.NOTIFICATIONS, icon: Bell },
    ],
  },
  {
    title: 'ADMINISTRATION',
    allowedRoles: ADMIN_ROLES,
    items: [
      {
        name: 'Users',
        to: ROUTES.USERS,
        icon: Users,
        allowedRoles: ADMIN_ROLES,
      },
      {
        name: 'Departments',
        to: ROUTES.DEPARTMENTS,
        icon: Building2,
        allowedRoles: ADMIN_ROLES,
      },
      {
        name: 'Organizations',
        to: ROUTES.ORGANIZATIONS,
        icon: Landmark,
        allowedRoles: ADMIN_ROLES,
      },
    ],
  },
  {
    title: 'ACCOUNT',
    allowedRoles: INTERNAL_ROLES,
    items: [{ name: 'Settings', to: ROUTES.SETTINGS, icon: Settings }],
  },
]

/**
 * Returns navigation sections filtered for the given user role.
 * CLIENT users receive an empty list so internal navigation never renders for them.
 */
export function getNavigationSectionsForRole(role) {
  if (!role || role === ROLES.CLIENT) return []

  return NAVIGATION_SECTIONS.reduce((acc, section) => {
    if (section.allowedRoles && !section.allowedRoles.includes(role)) {
      return acc
    }

    const visibleItems = section.items.filter(
      (item) => !item.allowedRoles || item.allowedRoles.includes(role)
    )

    if (visibleItems.length > 0) {
      acc.push({ ...section, items: visibleItems })
    }

    return acc
  }, [])
}
