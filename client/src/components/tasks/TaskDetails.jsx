import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { TaskStatusBadge } from './TaskStatusBadge'
import { TaskPriorityBadge } from './TaskPriorityBadge'
import { TaskAssignee } from './TaskAssignee'
import { DueDateIndicator } from './DueDateIndicator'
import { CommentList } from './collaboration/CommentList'
import { ActivityTimeline } from './collaboration/ActivityTimeline'
import { AttachmentList } from './collaboration/AttachmentList'
import { TaskSubmissionList } from './collaboration/TaskSubmissionList'
import { SubmitWorkModal } from './SubmitWorkModal'
import { taskSubmissionsApi } from '@/api/endpoints/taskSubmissions'
import { formatDateTime } from '@/utils/formatters'
import {
  Edit2,
  Trash2,
  ShieldCheck,
  FolderKanban,
  User,
  Calendar,
  CheckCircle2,
  Info,
  Clock,
  Hash,
  MessageSquare,
  History,
  Paperclip,
  FileText,
  Layers,
  UploadCloud,
} from 'lucide-react'

function SpecificationRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
      <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200/90 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
        <Icon className="w-3.5 h-3.5 text-slate-500" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
          {label}
        </p>
        <div className="text-xs text-slate-800 leading-normal">{children}</div>
      </div>
    </div>
  )
}

/**
 * TaskDetails — Operational Work Record layout.
 *
 * Displays a unified header, an always-accessible description and collaboration hub
 * on the left, and a persistent operational metadata sidebar on the right.
 */
export function TaskDetails({
  task,
  currentUser,
  isManagement = false,
  isViewer = false,
  canEdit = false,
  canDelete = false,
  onEdit,
  onDelete,
  onChangeStatus,
  onRefresh,
}) {
  const [activeTab, setActiveTab] = useState('comments')
  const [isSubmitWorkOpen, setIsSubmitWorkOpen] = useState(false)
  const [submissionsCount, setSubmissionsCount] = useState(() =>
    Array.isArray(task?.submissions) ? task.submissions.length : 0
  )
  const [latestSubmission, setLatestSubmission] = useState(() =>
    Array.isArray(task?.submissions) && task.submissions.length > 0 ? task.submissions[0] : null
  )
  const [submissionsRefreshKey, setSubmissionsRefreshKey] = useState(0)

  const handleSubmissionsChange = useCallback((items) => {
    const list = Array.isArray(items) ? items : []
    setSubmissionsCount(list.length)
    setLatestSubmission(list.length > 0 ? list[0] : null)
  }, [])

  useEffect(() => {
    if (!task?.id) {
      setSubmissionsCount(0)
      setLatestSubmission(null)
      return
    }
    if (Array.isArray(task.submissions)) {
      setSubmissionsCount(task.submissions.length)
      setLatestSubmission(task.submissions.length > 0 ? task.submissions[0] : null)
      return
    }

    let ignore = false
    taskSubmissionsApi
      .getTaskSubmissions(task.id)
      .then((res) => {
        if (ignore) return
        const items = res?.data?.submissions || res?.submissions || []
        const list = Array.isArray(items) ? items : []
        setSubmissionsCount(list.length)
        setLatestSubmission(list.length > 0 ? list[0] : null)
      })
      .catch(() => {
        // Keep existing count on transient fetch failure
      })

    return () => {
      ignore = true
    }
  }, [task?.id, task?.submissions])

  if (!task) return null

  const isCompleted = task.status === 'COMPLETED'
  const isCancelled = task.status === 'CANCELLED'
  const canSubmitWork =
    !isViewer &&
    !isCompleted &&
    !isCancelled &&
    (isManagement || task.assignedTo === currentUser?.id)
  const hasRevisionRequired =
    latestSubmission?.status === 'REVISION_REQUIRED' && !isCompleted && !isCancelled

  const TABS = [
    { id: 'comments', label: 'Comments', icon: MessageSquare },
    { id: 'submissions', label: `Work Submissions${submissionsCount > 0 ? ` (${submissionsCount})` : ''}`, icon: UploadCloud },
    { id: 'attachments', label: 'Attachments', icon: Paperclip },
    { id: 'activity', label: 'Activity Timeline', icon: History },
  ]

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* 1. Primary Work Record Header Card */}
      <Card className="border-slate-200/90 shadow-2xs">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              {/* Project & Workstream Context & Code */}
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                {task.project && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-[#5148E5] font-semibold">
                    <FolderKanban className="w-3.5 h-3.5 text-[#635BFF]" />
                    <span>{task.project.name}</span>
                    <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 rounded px-1.5 py-0.5 ml-1">
                      {task.project.code}
                    </span>
                  </div>
                )}
                {task.workstream && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200/80 rounded-md px-2 py-0.5 font-semibold">
                    <Layers className="w-3 h-3 text-indigo-600" />
                    <span>{task.workstream.name}</span>
                    {task.workstream.lead && (
                      <span className="text-[10px] text-indigo-500 font-normal">
                        • Lead: {task.workstream.lead.firstName} {task.workstream.lead.lastName}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Task Title */}
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-snug">
                {task.title}
              </h1>

              {/* Status, Priority, and Due Date badges */}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <TaskStatusBadge status={task.status} />
                <TaskPriorityBadge priority={task.priority} showIcon />

                {task.deadline?.isOverdue && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-2.5 py-0.5 shadow-2xs">
                    Overdue
                  </span>
                )}

                {task.deadline?.isDueToday && !task.deadline?.isOverdue && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-0.5 shadow-2xs">
                    Due Today
                  </span>
                )}
              </div>
            </div>

            {/* Top Action Affordances */}
            <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex-wrap">
              {canSubmitWork && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsSubmitWorkOpen(true)}
                  leftIcon={UploadCloud}
                  className="text-xs h-8 px-3 font-semibold shadow-xs"
                >
                  Submit Work
                </Button>
              )}

              {canEdit && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onChangeStatus}
                    className="flex items-center gap-1.5 text-xs h-8 px-3"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#635BFF]" />
                    <span>Change Status</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onEdit}
                    className="flex items-center gap-1.5 text-xs h-8 px-3"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit</span>
                  </Button>
                </>
              )}
              {canDelete && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={onDelete}
                  className="flex items-center gap-1.5 text-xs h-8 px-3"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Revision Required Alert Banner */}
      {hasRevisionRequired && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-bold">Revision Requested on Latest Submission</p>
              {latestSubmission?.reviewNote && (
                <p className="text-amber-800 leading-relaxed">
                  Reviewer feedback: &ldquo;{latestSubmission.reviewNote}&rdquo;
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveTab('submissions')}
              className="text-xs h-8 bg-white border-amber-200 text-amber-900 hover:bg-amber-100/60"
            >
              View Feedback
            </Button>
            {canSubmitWork && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsSubmitWorkOpen(true)}
                leftIcon={UploadCloud}
                className="text-xs h-8"
              >
                Resubmit Work
              </Button>
            )}
          </div>
        </div>
      )}

      {/* 2. Main Content & Sidebar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Description & Collaboration Hub */}
        <div className="lg:col-span-8 space-y-6">
          {/* Description Card */}
          <Card className="border-slate-200/90 shadow-2xs">
            <CardContent className="p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <FileText className="w-4 h-4 text-[#635BFF]" />
                <span>Description & Deliverable Scope</span>
              </div>

              {task.description ? (
                <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap max-w-prose">
                  {task.description}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  No additional description provided for this deliverable.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Collaboration Tabs Hub */}
          <Card className="border-slate-200/90 shadow-2xs">
            <div className="border-b border-slate-200/80 px-4 sm:px-6 pt-3 bg-slate-50/50">
              <div className="flex items-center gap-1 overflow-x-auto">
                {TABS.map((tab) => {
                  const Icon = tab.icon
                  const isActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${isActive
                        ? 'border-[#635BFF] text-[#635BFF] bg-white rounded-t-lg shadow-2xs'
                        : 'border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300'
                        }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#635BFF]' : 'text-slate-400'}`} />
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <CardContent className="p-5 sm:p-6">
              {/* Tab 1: Comments */}
              {activeTab === 'comments' && (
                <div className="animate-in fade-in duration-150">
                  <CommentList
                    taskId={task.id}
                    currentUser={currentUser}
                    isManagement={isManagement}
                    isViewer={isViewer}
                  />
                </div>
              )}

              {/* Tab 2: Work Submissions */}
              {activeTab === 'submissions' && (
                <div className="animate-in fade-in duration-150">
                  <TaskSubmissionList
                    taskId={task.id}
                    isManagement={isManagement}
                    isViewer={isViewer}
                    refreshKey={submissionsRefreshKey}
                    onSubmissionsChange={handleSubmissionsChange}
                    onReviewComplete={onRefresh}
                  />
                </div>
              )}

              {/* Tab 3: Attachments */}
              {activeTab === 'attachments' && (
                <div className="animate-in fade-in duration-150">
                  <AttachmentList
                    taskId={task.id}
                    currentUser={currentUser}
                    isManagement={isManagement}
                    isViewer={isViewer}
                    canUpdate={canEdit}
                  />
                </div>
              )}

              {/* Tab 4: Activity Timeline */}
              {activeTab === 'activity' && (
                <div className="animate-in fade-in duration-150">
                  <ActivityTimeline taskId={task.id} />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Persistent Operational Metadata Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <Card className="border-slate-200/90 shadow-2xs">
            <CardContent className="p-5">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#635BFF]" />
                Operational Metadata
              </h3>

              <div className="divide-y divide-slate-100 text-xs">
                {/* Assignee */}
                <SpecificationRow icon={User} label="Primary Owner">
                  <TaskAssignee assignee={task.assignee} />
                </SpecificationRow>

                {/* Target Due Date */}
                <SpecificationRow icon={Calendar} label="Target Deadline">
                  {task.dueDate ? (
                    <DueDateIndicator dueDate={task.dueDate} deadline={task.deadline} />
                  ) : (
                    <span className="text-slate-400">No deadline set</span>
                  )}
                </SpecificationRow>

                {/* Project */}
                {task.project && (
                  <SpecificationRow icon={FolderKanban} label="Project Context">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-800">{task.project.name}</span>
                      <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 rounded px-1.5 py-0.5">
                        {task.project.code}
                      </span>
                    </div>
                  </SpecificationRow>
                )}

                {/* Workstream */}
                <SpecificationRow icon={Layers} label="Assigned Workstream">
                  {task.workstream ? (
                    <div>
                      <span className="font-semibold text-slate-800">{task.workstream.name}</span>
                      {task.workstream.code && (
                        <span className="text-[10px] text-slate-400 font-mono ml-1.5">({task.workstream.code})</span>
                      )}
                      {task.workstream.lead && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Lead: {task.workstream.lead.firstName} {task.workstream.lead.lastName}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-400 italic">Unassigned Workstream</span>
                  )}
                </SpecificationRow>

                {/* Created By */}
                <SpecificationRow icon={User} label="Created By">
                  <TaskAssignee assignee={task.creator} />
                </SpecificationRow>

                {/* Created At */}
                <SpecificationRow icon={Clock} label="Creation Date">
                  <span className="text-slate-600 font-mono text-[11px]">
                    {formatDateTime(task.createdAt)}
                  </span>
                </SpecificationRow>

                {/* Last Updated */}
                <SpecificationRow icon={Clock} label="Last Activity">
                  <span className="text-slate-600 font-mono text-[11px]">
                    {formatDateTime(task.updatedAt)}
                  </span>
                </SpecificationRow>

                {/* Completion Timestamp */}
                {isCompleted && task.completedAt && (
                  <SpecificationRow icon={CheckCircle2} label="Resolution Time">
                    <span className="text-emerald-700 font-semibold font-mono text-[11px]">
                      {formatDateTime(task.completedAt)}
                    </span>
                  </SpecificationRow>
                )}

                {/* Cancelled Indicator */}
                {isCancelled && (
                  <SpecificationRow icon={Info} label="State Notice">
                    <span className="text-slate-500 font-medium">Deliverable cancelled</span>
                  </SpecificationRow>
                )}

                {/* Task ID identifier */}
                <SpecificationRow icon={Hash} label="Technical Reference">
                  <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                    {task.id}
                  </span>
                </SpecificationRow>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Submit Work Modal Dialog */}
      <SubmitWorkModal
        isOpen={isSubmitWorkOpen}
        onClose={() => setIsSubmitWorkOpen(false)}
        taskId={task.id}
        onSubmissionSuccess={() => {
          setActiveTab('submissions')
          setSubmissionsRefreshKey((prev) => prev + 1)
          if (onRefresh) onRefresh()
        }}
      />
    </div>
  )
}
