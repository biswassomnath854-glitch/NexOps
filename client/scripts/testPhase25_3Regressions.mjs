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

test('Group 1: Unassigned filter supported in validator/service and TasksPage preserves filters & adds My Tasks', () => {
  const validatorSrc = readServer('validators/taskValidator.js')
  const taskServiceSrc = readServer('services/taskService.js')
  const tasksPageSrc = readClient('pages/tasks/TasksPage.jsx')
  const filtersSrc = readClient('components/tasks/TaskFilters.jsx')
  const taskDetailsPageSrc = readClient('pages/tasks/TaskDetailsPage.jsx')

  assert.ok(validatorSrc.includes('Joi.string().valid("unassigned")'))
  assert.ok(taskServiceSrc.includes('assignedTo === "unassigned"') && taskServiceSrc.includes('assignedTo: null'))
  assert.ok(
    tasksPageSrc.includes('if (error && projects.length === 0 && !isProjectsLoading)'),
    'TasksPage must keep project selector and filters mounted on task-fetch errors'
  )
  assert.ok(filtersSrc.includes('handleToggleMyTasks') && filtersSrc.includes('My Tasks'))
  assert.ok(
    taskDetailsPageSrc.includes('getProjectWorkstreams') &&
      taskDetailsPageSrc.includes('workstreams={workstreams}'),
    'TaskDetailsPage must load and pass workstreams to TaskForm'
  )
})

test('Group 2: ProjectDetails uses onCreateTask + overview health counts and ProjectDetailsPage uses TaskCard onView', () => {
  const projDetailsPageSrc = readClient('pages/projects/ProjectDetailsPage.jsx')
  const projDetailsSrc = readClient('components/projects/ProjectDetails.jsx')

  assert.ok(projDetailsPageSrc.includes('onView={() => navigate(ROUTES.TASK_DETAILS(task.id))}'))
  assert.ok(!projDetailsPageSrc.includes('<TaskCard\n                      key={task.id}\n                      task={task}\n                      onClick='))
  assert.ok(projDetailsPageSrc.includes('healthSummary={projectHealth?.tasks}'))
  assert.ok(projDetailsPageSrc.includes('onCreateTask={!isViewer ? () => setIsCreateTaskOpen(true) : null}'))
  assert.ok(projDetailsSrc.includes('healthSummary?.total ?? tasks.length'))
  assert.ok(!projDetailsSrc.includes('Create Task in Tasks Workspace'))
})

test('Group 3: Submission validation, 10MB limit, revision alert, attachment lock, TaskActivity & notificationService', () => {
  const modalSrc = readClient('components/tasks/SubmitWorkModal.jsx')
  const taskDetailsSrc = readClient('components/tasks/TaskDetails.jsx')
  const attachListSrc = readClient('components/tasks/collaboration/AttachmentList.jsx')
  const attachItemSrc = readClient('components/tasks/collaboration/AttachmentItem.jsx')
  const activityItemSrc = readClient('components/tasks/collaboration/ActivityItem.jsx')
  const subCtrlSrc = readServer('controllers/taskSubmissionController.js')
  const subSvcSrc = readServer('services/taskSubmissionService.js')
  const attachSvcSrc = readServer('services/taskAttachmentService.js')

  assert.ok(modalSrc.includes('10MB each') && !modalSrc.includes('25MB each'))
  assert.ok(modalSrc.includes('trimmedNote.length < 2') && modalSrc.includes('MAX_FILE_SIZE_BYTES'))
  assert.ok(
    taskDetailsSrc.includes('!isCompleted &&') &&
      taskDetailsSrc.includes('!isCancelled &&') &&
      taskDetailsSrc.includes('Revision Requested on Latest Submission')
  )
  assert.ok(attachListSrc.includes('!attachment.isSubmissionAttachment'))
  assert.ok(attachItemSrc.includes('attachment.isSubmissionAttachment') && attachItemSrc.includes('Deliverable'))
  assert.ok(activityItemSrc.includes("metadata?.event === 'WORK_SUBMITTED'"))

  assert.ok(subCtrlSrc.includes('note.trim().length < 2'))
  assert.ok(subSvcSrc.includes('INVALID_TASK_STATUS_FOR_SUBMISSION'))
  assert.ok(subSvcSrc.includes('SUBMISSION_ALREADY_REVIEWED'))
  assert.ok(subSvcSrc.includes('taskActivityService'))
  assert.ok(subSvcSrc.includes('notificationService.createTaskNotifications'))
  assert.ok(!subSvcSrc.includes('Notification.create('))
  assert.ok(attachSvcSrc.includes('SUBMISSION_ATTACHMENT_LOCKED') && attachSvcSrc.includes('isSubmissionAttachment'))
})

test('Group 4: Backend authorization enforces VIEWER blocks, management-only assignment/completion, and ProjectMember assignee check', () => {
  const mwSrc = readServer('middleware/taskAuthorizationMiddleware.js')
  const commentSvcSrc = readServer('services/taskCommentService.js')
  const taskSvcSrc = readServer('services/taskService.js')

  assert.ok(mwSrc.includes('TASK_CREATION_FORBIDDEN') && mwSrc.includes('req.user.role === "VIEWER"'))
  assert.ok(commentSvcSrc.includes('COMMENT_CREATE_FORBIDDEN') && commentSvcSrc.includes('resolvedRole === "VIEWER"'))
  assert.ok(taskSvcSrc.includes('TASK_CREATE_FORBIDDEN') && taskSvcSrc.includes('TASK_ASSIGNMENT_FORBIDDEN'))
  assert.ok(taskSvcSrc.includes('TASK_STATUS_FORBIDDEN') && taskSvcSrc.includes('Assigned user must be an active member of this project.'))
})

test('Group 5: Workstream Code required, TEAM_LEAD client visibility & approval gating, Claim Task error, non-admin Org filter', () => {
  const wsModalSrc = readClient('components/workstreams/WorkstreamModal.jsx')
  const docListSrc = readClient('components/documents/ProjectDocumentList.jsx')
  const approvalSrc = readClient('components/projects/ProjectApprovalSection.jsx')
  const healthPageSrc = readClient('pages/health/ProjectHealthPage.jsx')
  const projectsPageSrc = readClient('pages/projects/ProjectsPage.jsx')

  assert.ok(!wsModalSrc.includes('(Optional)') && wsModalSrc.includes('Workstream code is required'))
  assert.ok(docListSrc.includes('canManageClientVisibility') && docListSrc.includes('Document Action Failed'))
  assert.ok(approvalSrc.includes('canViewClientPortalDetails'))
  assert.ok(healthPageSrc.includes('Unable to claim this task'))
  assert.ok(projectsPageSrc.includes('{isAdmin && ('))
})
