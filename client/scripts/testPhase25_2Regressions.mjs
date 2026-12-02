import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getNavigationSectionsForRole } from '../src/constants/navigation.js'
import { ROLES } from '../src/constants/roles.js'
import { ROUTES } from '../src/constants/routes.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientSrcDir = path.resolve(__dirname, '../src')
const serverSrcDir = path.resolve(__dirname, '../../server/src')

function readClient(relPath) {
  return fs.readFileSync(path.join(clientSrcDir, relPath), 'utf8')
}

function readServer(relPath) {
  return fs.readFileSync(path.join(serverSrcDir, relPath), 'utf8')
}

function getAllNavHrefs(role) {
  return getNavigationSectionsForRole(role).flatMap((section) =>
    section.items.map((item) => item.to)
  )
}

test('Phase 25.2 A: getNavigationSectionsForRole enforces exact visibility for all 7 roles', () => {
  for (const adminRole of [ROLES.SUPER_ADMIN, ROLES.ADMIN]) {
    const hrefs = getAllNavHrefs(adminRole)
    assert.ok(hrefs.includes(ROUTES.WORKLOAD), `${adminRole} sees Workload`)
    assert.ok(hrefs.includes(ROUTES.ANALYTICS), `${adminRole} sees Analytics`)
    assert.ok(hrefs.includes(ROUTES.USERS), `${adminRole} sees Users`)
    assert.ok(hrefs.includes(ROUTES.DEPARTMENTS), `${adminRole} sees Departments`)
    assert.ok(hrefs.includes(ROUTES.ORGANIZATIONS), `${adminRole} sees Organizations`)
    assert.ok(hrefs.includes(ROUTES.SETTINGS), `${adminRole} sees Settings`)
  }

  for (const mgmtRole of [ROLES.MANAGER, ROLES.TEAM_LEAD]) {
    const sections = getNavigationSectionsForRole(mgmtRole)
    const hrefs = getAllNavHrefs(mgmtRole)
    assert.ok(hrefs.includes(ROUTES.WORKLOAD), `${mgmtRole} sees Workload`)
    assert.ok(hrefs.includes(ROUTES.ANALYTICS), `${mgmtRole} sees Analytics`)
    assert.ok(hrefs.includes(ROUTES.SETTINGS), `${mgmtRole} sees Settings`)
    assert.ok(!hrefs.includes(ROUTES.USERS), `${mgmtRole} hides Users`)
    assert.ok(!hrefs.includes(ROUTES.DEPARTMENTS), `${mgmtRole} hides Departments`)
    assert.ok(!hrefs.includes(ROUTES.ORGANIZATIONS), `${mgmtRole} hides Organizations`)
    assert.ok(
      !sections.some((s) => s.title === 'ADMINISTRATION'),
      `${mgmtRole} has no ADMINISTRATION section header`
    )
    assert.ok(
      sections.some((s) => s.title === 'ACCOUNT'),
      `${mgmtRole} has Settings under ACCOUNT`
    )
  }

  for (const staffRole of [ROLES.EMPLOYEE, ROLES.VIEWER]) {
    const sections = getNavigationSectionsForRole(staffRole)
    const hrefs = getAllNavHrefs(staffRole)
    assert.deepEqual(hrefs, [
      ROUTES.DASHBOARD,
      ROUTES.TASKS,
      ROUTES.PROJECTS,
      ROUTES.PROJECT_HEALTH,
      ROUTES.NOTIFICATIONS,
      ROUTES.SETTINGS,
    ])
    assert.ok(!sections.some((s) => s.title === 'ADMINISTRATION'))
  }

  assert.deepEqual(getNavigationSectionsForRole(ROLES.CLIENT), [])
  assert.deepEqual(getNavigationSectionsForRole(null), [])
})

test('Phase 25.2 A & F: Sidebar and MobileNav share navigation config without duplicate hardcoded lists', () => {
  const sidebarSrc = readClient('layouts/Sidebar.jsx')
  const mobileSrc = readClient('layouts/MobileNav.jsx')

  assert.ok(sidebarSrc.includes('getNavigationSectionsForRole'))
  assert.ok(mobileSrc.includes('getNavigationSectionsForRole'))
  assert.ok(!sidebarSrc.includes('navigationSections = ['))
  assert.ok(!mobileSrc.includes('navigationSections = ['))
})

test('Phase 25.2 B: Route authorization aligns with navigation roles and prevents CLIENT/inactive redirect loops', () => {
  const routesSrc = readClient('routes/index.jsx')
  const unauthSrc = readClient('pages/UnauthorizedPage.jsx')
  const publicSrc = readClient('routes/PublicRoute.jsx')
  const notFoundSrc = readClient('pages/NotFoundPage.jsx')

  assert.ok(
    routesSrc.includes('<ProtectedRoute allowedRoles={MANAGEMENT_ROLES} />'),
    'Workload and Analytics must be guarded by MANAGEMENT_ROLES'
  )
  assert.ok(
    routesSrc.includes('<ProtectedRoute allowedRoles={ADMIN_ROLES} />'),
    'Users, Departments, and Organizations must be guarded by ADMIN_ROLES'
  )

  assert.ok(
    unauthSrc.includes('ROUTES.CLIENT_PROJECTS') && unauthSrc.includes('USER_STATUS.ACTIVE'),
    'UnauthorizedPage must redirect CLIENT to CLIENT_PROJECTS and prevent inactive redirect loops'
  )
  assert.ok(
    publicSrc.includes('USER_STATUS.ACTIVE') && publicSrc.includes("startsWith('/client')"),
    'PublicRoute must guard inactive accounts and role-mismatched return paths'
  )
  assert.ok(
    notFoundSrc.includes('ROUTES.CLIENT_PROJECTS') && notFoundSrc.includes('USER_STATUS.ACTIVE'),
    'NotFoundPage must adapt fallback destination by role and status'
  )
})

test('Phase 25.2 C: DashboardQuickActions, SettingsPage, and ProjectApprovalSection align with role permissions', () => {
  const quickSrc = readClient('components/dashboard/DashboardQuickActions.jsx')
  const settingsSrc = readClient('pages/admin/SettingsPage.jsx')
  const approvalSrc = readClient('components/projects/ProjectApprovalSection.jsx')

  assert.ok(quickSrc.includes('MANAGEMENT_ROLES') && quickSrc.includes('ROLES.CLIENT'))
  assert.ok(!settingsSrc.includes("View: 'Authorized'") && settingsSrc.includes('Read Only'))
  assert.ok(
    approvalSrc.includes('[ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.MANAGER].includes(currentUser.role)'),
    'Submit for approval must exclude TEAM_LEAD to match backend route authorization'
  )
})

test('Phase 25.2 D: Employee TaskForm and TaskStatusChangeModal hide unauthorized assignee and completion/cancellation controls', () => {
  const formSrc = readClient('components/tasks/TaskForm.jsx')
  const statusSrc = readClient('components/tasks/TaskStatusChangeModal.jsx')
  const taskRoutesSrc = readServer('routes/taskRoutes.js')

  assert.ok(formSrc.includes('MANAGEMENT_ROLES') && formSrc.includes('isManagement'))
  assert.ok(formSrc.includes('{isManagement && (') && formSrc.includes('if (isManagement) {'))
  assert.ok(formSrc.includes("RESTRICTED_EMPLOYEE_STATUSES = ['COMPLETED', 'CANCELLED']"))
  assert.ok(
    statusSrc.includes('MANAGEMENT_ROLES') &&
      statusSrc.includes("status !== 'COMPLETED' && status !== 'CANCELLED'")
  )
  // Backend authorization remains intact and untouched
  assert.ok(
    taskRoutesSrc.includes('blockClientRole') &&
      taskRoutesSrc.includes('authorizeTaskAccess') &&
      taskRoutesSrc.includes('authorizeProjectTaskListAccess')
  )
})

test('Phase 25.2 E: GlobalSearch restricts Users results to admins and scopes non-management projects on backend', () => {
  const modalSrc = readClient('components/common/GlobalSearchModal.jsx')
  const serviceSrc = readServer('services/globalSearchService.js')

  assert.ok(modalSrc.includes('ADMIN_ROLES') && modalSrc.includes('canSearchUsers'))
  assert.ok(modalSrc.includes('isClient') && modalSrc.includes('if (canSearchUsers)'))
  assert.ok(
    serviceSrc.includes('ADMIN_ROLES.includes(user.role)') &&
      serviceSrc.includes('ProjectMember.findAll') &&
      serviceSrc.includes('!MANAGEMENT_ROLES.includes(')
  )
})

test('Phase 25.2 F: Duplicate page breadcrumbs removed and dynamic/route labels aligned', () => {
  const breadcrumbsSrc = readClient('components/common/Breadcrumbs.jsx')
  const analyticsSrc = readClient('pages/analytics/AnalyticsPage.jsx')
  const workloadSrc = readClient('pages/workload/WorkloadPage.jsx')
  const notifCenterSrc = readClient('pages/notifications/NotificationCenterPage.jsx')
  const notifPrefSrc = readClient('pages/notifications/NotificationPreferencesPage.jsx')
  const taskDetailsSrc = readClient('pages/tasks/TaskDetailsPage.jsx')
  const projectHealthSrc = readClient('pages/health/ProjectHealthPage.jsx')

  assert.ok(breadcrumbsSrc.includes("health: 'Health'") && breadcrumbsSrc.includes("preferences: 'Preferences'"))
  for (const [name, src] of [
    ['AnalyticsPage', analyticsSrc],
    ['WorkloadPage', workloadSrc],
    ['NotificationCenterPage', notifCenterSrc],
    ['NotificationPreferencesPage', notifPrefSrc],
  ]) {
    assert.ok(!src.includes('breadcrumbs={['), `${name} must not render duplicate PageHeader breadcrumbs`)
  }
  assert.ok(!taskDetailsSrc.includes('>Tasks<') && !taskDetailsSrc.includes('Top breadcrumb'))
  assert.ok(projectHealthSrc.includes('setBreadcrumbLabel(routeProjectId, label)'))
})
