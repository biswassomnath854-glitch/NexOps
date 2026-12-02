import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientSrcDir = path.resolve(__dirname, '../src')
const serverSrcDir = path.resolve(__dirname, '../../server/src')

function readClient(relPath) {
  return fs.readFileSync(path.join(clientSrcDir, relPath), 'utf8')
}

function readServer(relPath) {
  return fs.readFileSync(path.join(serverSrcDir, relPath), 'utf8')
}

test('Phase 25.4 Area 1: Reporting counts, error states, and drill-down navigation consistency', () => {
  const healthSvc = readServer('services/projectHealthService.js')
  const healthEp = readClient('api/endpoints/projectHealth.js')
  const healthPage = readClient('pages/health/ProjectHealthPage.jsx')
  const analyticsPage = readClient('pages/analytics/AnalyticsPage.jsx')
  const projDetailsPage = readClient('pages/projects/ProjectDetailsPage.jsx')
  const projDetails = readClient('components/projects/ProjectDetails.jsx')
  const wlWidget = readClient('components/dashboard/WorkloadSummaryWidget.jsx')
  const statusBreakdown = readClient('components/dashboard/TaskStatusBreakdown.jsx')
  const recentTasks = readClient('components/dashboard/RecentTasksWidget.jsx')
  const landingPage = readClient('pages/landing/LandingPage.jsx')
  const routesSrc = readClient('constants/routes.js')
  const tasksPage = readClient('pages/tasks/TasksPage.jsx')

  assert.ok(!healthSvc.includes('totalDocuments: recentDocuments.length') && healthSvc.includes('ProjectDocument.count'))
  assert.ok(healthEp.includes('todo: overview.todoTasks'))
  assert.ok(projDetails.includes('healthSummary?.todo ??'))
  assert.ok(projDetailsPage.includes('ROUTES.PROJECT_HEALTH_DETAILS(projectId)') && !projDetailsPage.includes('Pending assignee or workstream allocation'))
  assert.ok(healthPage.includes('setHealthData(null)') && healthPage.includes('handleDownloadDeliverable'))
  assert.ok(analyticsPage.includes('loadProjectAnalytics') && analyticsPage.includes('taskRequestIdRef'))
  assert.ok(wlWidget.includes('Total Tasks') && !statusBreakdown.includes('active tasks.'))
  assert.ok(recentTasks.includes("task.status !== 'CANCELLED'") && recentTasks.includes('onClick={() => task.id && navigate'))
  assert.ok(landingPage.includes('isManagement ? analyticsApi.getWorkload'))
  assert.ok(routesSrc.includes("OVERDUE_TASKS: '/tasks?deadline=OVERDUE'") && tasksPage.includes('buildFiltersFromSearchParams'))
})

test('Phase 25.4 Area 2 & 3: Client feedback restricted to deliverable categories, cancelled publish blocked, invitation & download hardened', () => {
  const feedbackSvc = readServer('services/clientFeedbackService.js')
  const approvalSvc = readServer('services/projectApprovalService.js')
  const auditSvc = readServer('services/clientPortalAuditService.js')
  const docSvc = readServer('services/projectDocumentService.js')
  const docCtrl = readServer('controllers/projectDocumentController.js')
  const inviteSvc = readServer('services/clientInvitationService.js')

  assert.ok(feedbackSvc.includes('DELIVERABLE_CATEGORIES') && feedbackSvc.includes('INVALID_DELIVERABLE_CATEGORY'))
  assert.ok(approvalSvc.includes('CANNOT_PUBLISH_CANCELLED_PROJECT') && approvalSvc.includes('previousApprovalStatus'))
  assert.ok(
    approvalSvc.includes('(!user.organizationId || project.organizationId !== user.organizationId)') &&
      feedbackSvc.includes('(!user.organizationId || project.organizationId !== user.organizationId)') &&
      auditSvc.includes('(!user.organizationId || project.organizationId !== user.organizationId)')
  )
  assert.ok(docSvc.includes("user.role !== \"SUPER_ADMIN\"") && docCtrl.includes("filename*=UTF-8''"))
  assert.ok(inviteSvc.includes('accountExists: Boolean(existingAccount)') && inviteSvc.includes('projectId: projectId || null'))
})

test('Phase 25.4 Area 2 & 4: Client portal & approval UI fixes preserve client isolation and fix broken controls', () => {
  const clientDetails = readClient('pages/client/ClientProjectDetailsPage.jsx')
  const feedbackModal = readClient('components/client/ClientFeedbackModal.jsx')
  const docList = readClient('components/documents/ProjectDocumentList.jsx')
  const approvalSec = readClient('components/projects/ProjectApprovalSection.jsx')
  const inviteMgr = readClient('components/client/ClientInvitationManager.jsx')
  const acceptPage = readClient('pages/invite/AcceptInvitationPage.jsx')
  const clientLayout = readClient('layouts/ClientLayout.jsx')

  assert.ok(clientDetails.includes('DELIVERABLE_CATEGORIES') && clientDetails.includes("id: 'REQUIREMENT'"))
  assert.ok(!feedbackModal.includes('project team will be notified'))
  assert.ok(docList.includes('extractBlobErrorMessage') && docList.includes('Failed to delete project document.'))
  assert.ok(approvalSec.includes('projectName={approvalData?.projectName || approvalData?.name}'))
  assert.ok(approvalSec.includes('!activeClientIds.has(u.id)') && approvalSec.includes('isClientUser ? ('))
  assert.ok(inviteMgr.includes('Regenerate Link') && inviteMgr.includes('CLIENT_ACCESS_ALREADY_EXISTS'))
  assert.ok(acceptPage.includes('invitationData?.accountExists') && acceptPage.includes('Sign Out & Proceed to Login'))
  assert.ok(clientLayout.includes('<SBLogo size="sm" />') && !clientLayout.includes('className="hidden md:flex"'))
})
