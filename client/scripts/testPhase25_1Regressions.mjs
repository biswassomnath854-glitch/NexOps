import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractBlobErrorMessage } from '../src/utils/errors.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientSrcDir = path.resolve(__dirname, '../src')

function readSrc(relPath) {
  return fs.readFileSync(path.join(clientSrcDir, relPath), 'utf8')
}

function walkJsx(dir) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) results.push(...walkJsx(full))
    else if (/\.(js|jsx)$/.test(entry.name)) results.push(full)
  }
  return results
}

test('Task 1: extractBlobErrorMessage parses JSON Blob errors and falls back cleanly', async () => {
  const jsonBlob = new Blob(
    [JSON.stringify({ success: false, message: 'Document access has been revoked.' })],
    { type: 'application/json' }
  )

  const fromResponseData = await extractBlobErrorMessage({
    message: 'Generic HTTP 403',
    response: { status: 403, data: jsonBlob },
  })
  assert.equal(fromResponseData, 'Document access has been revoked.')

  const fromRaw = await extractBlobErrorMessage({
    message: 'Generic HTTP 404',
    raw: new Blob([JSON.stringify({ message: 'Deliverable file not found on disk.' })], {
      type: 'application/json',
    }),
  })
  assert.equal(fromRaw, 'Deliverable file not found on disk.')

  const nonJsonBlob = await extractBlobErrorMessage({
    message: 'Server returned 500',
    response: { status: 500, data: new Blob(['<html>Error</html>'], { type: 'text/html' }) },
  })
  assert.equal(nonJsonBlob, 'Server returned 500')

  const plainError = await extractBlobErrorMessage(new Error('Network offline'))
  assert.equal(plainError, 'Network offline')
})

test('Task 1: ClientProjectDetailsPage treats download response directly as Blob and shows inline error', () => {
  const src = readSrc('pages/client/ClientProjectDetailsPage.jsx')
  assert.ok(!src.includes('new Blob([response.data]'), 'Must not unwrap response.data again')
  assert.ok(src.includes('response instanceof Blob'), 'Must handle direct Blob response')
  assert.ok(src.includes('extractBlobErrorMessage'), 'Must parse JSON Blob errors')
  assert.ok(!src.includes('alert('), 'Must display UI error instead of blocking alert()')
})

test('Task 2: ProjectDetailsPage separates project-level loading from task-filter loading and avoids duplicate fetch', () => {
  const pageSrc = readSrc('pages/projects/ProjectDetailsPage.jsx')
  const detailsSrc = readSrc('components/projects/ProjectDetails.jsx')

  const loadProjectMatch = pageSrc.match(
    /const loadProjectData = useCallback\([\s\S]*?\}, \[([^\]]*)\]\)/
  )
  assert.ok(loadProjectMatch, 'loadProjectData useCallback must exist')
  assert.ok(
    !loadProjectMatch[1].includes('taskFilters'),
    'loadProjectData must not depend on taskFilters'
  )

  const loadTasksMatch = pageSrc.match(
    /const loadProjectTasks = useCallback\([\s\S]*?\}, \[([^\]]*)\]\)/
  )
  assert.ok(loadTasksMatch, 'loadProjectTasks useCallback must exist')
  assert.ok(
    loadTasksMatch[1].includes('taskFilters'),
    'loadProjectTasks must depend on taskFilters'
  )

  assert.ok(pageSrc.includes('tasks={overviewTasks}'), 'ProjectDetailsPage must pass tasks prop')
  assert.ok(
    detailsSrc.includes('if (propTasks !== undefined)'),
    'ProjectDetails must skip duplicate fetch when tasks prop is supplied'
  )
})

test('Task 3: TaskDetails initializes submission count & stabilizes callbacks; TaskSubmissionList disables reviewed actions', () => {
  const detailsSrc = readSrc('components/tasks/TaskDetails.jsx')
  const listSrc = readSrc('components/tasks/collaboration/TaskSubmissionList.jsx')

  assert.ok(
    /taskSubmissionsApi\s*\.getTaskSubmissions\(task\.id\)/.test(detailsSrc),
    'TaskDetails must initialize submission count from API when not preloaded'
  )
  assert.ok(
    detailsSrc.includes('const handleSubmissionsChange = useCallback('),
    'TaskDetails must stabilize onSubmissionsChange with useCallback'
  )
  assert.ok(
    detailsSrc.includes('onSubmissionsChange={handleSubmissionsChange}'),
    'TaskDetails must pass stabilized handleSubmissionsChange'
  )

  const loadSubMatch = listSrc.match(/const loadSubmissions = useCallback\([\s\S]*?\}, \[([^\]]*)\]\)/)
  assert.ok(loadSubMatch, 'loadSubmissions useCallback must exist')
  assert.ok(
    !loadSubMatch[1].includes('onSubmissionsChange'),
    'loadSubmissions must not depend on onSubmissionsChange identity'
  )
  assert.ok(
    listSrc.includes('const isReviewed = isApproved || isRevisionRequired'),
    'TaskSubmissionList must identify already-reviewed submissions'
  )
  assert.ok(
    listSrc.includes('disabled={actionLoadingId === sub.id || isReviewed}'),
    'Review buttons must be disabled for already-reviewed submissions'
  )
})

test('Task 4: ProjectHealthPage loads accessible projects once and removes unused allProjectsSummary', () => {
  const healthSrc = readSrc('pages/health/ProjectHealthPage.jsx')

  assert.ok(!healthSrc.includes('allProjectsSummary'), 'Unused allProjectsSummary state must be removed')
  assert.ok(
    !healthSrc.includes('getAllProjectsHealth'),
    'Unused getAllProjectsHealth call must be removed'
  )
  assert.ok(
    !healthSrc.includes('}, [selectedProjectId])\n\n  // 2.'),
    'loadProjects effect must not depend on selectedProjectId'
  )
  assert.ok(
    healthSrc.includes('if (!selectedProjectId)'),
    'fetchHealth must guard against empty selectedProjectId'
  )
})

test('Task 5: Shared UI props (Modal size, ConfirmationModal tone, Button/Badge variants, Select placeholder) are valid across client/src', () => {
  const selectSrc = readSrc('components/forms/Select.jsx')
  assert.ok(selectSrc.includes('hasEmptyOption'), 'Select must check for existing empty-string option')

  const validBtn = new Set(['primary', 'secondary', 'outline', 'ghost', 'danger', 'success'])
  const validBadge = new Set(['neutral', 'primary', 'success', 'warning', 'danger', 'info'])

  for (const filePath of walkJsx(clientSrcDir)) {
    const txt = fs.readFileSync(filePath, 'utf8')
    let m

    const modRe = /<Modal\b([\s\S]*?)>/g
    while ((m = modRe.exec(txt)) !== null) {
      assert.ok(!/\bmaxWidth\b/.test(m[1]), `Unexpected maxWidth prop on Modal in ${filePath}`)
    }

    const cmRe = /<ConfirmationModal\b([\s\S]*?)\/>/g
    while ((m = cmRe.exec(txt)) !== null) {
      assert.ok(
        !/\b(?:confirmVariant|variant|confirmLabel|cancelLabel|onCancel)\b/.test(m[1]),
        `Unsupported ConfirmationModal prop in ${filePath}`
      )
    }

    for (const [tag, validSet] of [
      ['Button', validBtn],
      ['Badge', validBadge],
    ]) {
      const re = new RegExp('<' + tag + '\\b([^>]*?)(?:/>|>)', 'g')
      while ((m = re.exec(txt)) !== null) {
        const vm = m[1].match(/\bvariant=["']([^"']+)["']/)
        if (vm) {
          assert.ok(
            validSet.has(vm[1]),
            `Unsupported ${tag} variant="${vm[1]}" in ${filePath}`
          )
        }
      }
    }
  }
})

test('Task 6: Project Team buttons respect member management availability and Open Portal preserves client-only isolation', () => {
  const cardSrc = readSrc('components/projects/ProjectCard.jsx')
  const tableSrc = readSrc('components/projects/ProjectTable.jsx')
  const approvalSrc = readSrc('components/projects/ProjectApprovalSection.jsx')
  const protectedRouteSrc = readSrc('routes/ProtectedRoute.jsx')

  assert.ok(
    cardSrc.includes('{onManageMembers && (') && cardSrc.includes('<span>Team</span>'),
    'ProjectCard must hide Team button when onManageMembers is unavailable'
  )
  assert.ok(
    tableSrc.includes('{onManageMembers && (') && tableSrc.includes('title="Manage team members"'),
    'ProjectTable must hide Team action when onManageMembers is unavailable'
  )
  assert.ok(
    approvalSrc.includes('isClientUser ? (') && approvalSrc.includes('Open Portal'),
    'ProjectApprovalSection must gate Open Portal behind CLIENT role check'
  )
  assert.ok(
    protectedRouteSrc.includes("allowedRoles.includes('CLIENT') && user && user.role !== 'CLIENT'"),
    'ProtectedRoute must preserve strict client portal isolation'
  )
})
