import apiClient from '../client'
import { API_ENDPOINTS } from '@/constants/api'

/**
 * Normalizes backend `getProjectHealth` payload ({ data: { health } } or direct)
 * into a single consistent shape consumed by ProjectHealthPage and ProjectDetailsPage.
 */
export function normalizeProjectHealth(response) {
  const raw = response?.data?.health || response?.health || response?.data || response
  if (!raw || typeof raw !== 'object') return null

  const overview = raw.overview || {}
  const deliverables = raw.deliverables || {}
  const unassignedWork = raw.unassignedWork || {}
  const blockedWork = raw.blockedWork || raw.blockedTasks || []
  const unassignedList =
    unassignedWork.noAssignee ||
    (Array.isArray(raw.unassignedTasks) ? raw.unassignedTasks : [])
  const rawWorkstreams = raw.workstreamSummaries || raw.workstreams || []

  const workstreams = rawWorkstreams.map((ws) => ({
    ...ws,
    memberCount: ws.memberCount ?? ws.membersCount ?? ws.metrics?.memberCount ?? 0,
    totalTasks: ws.totalTasks ?? ws.metrics?.totalTasks ?? ws.metrics?.total ?? 0,
    completedTasks: ws.completedTasks ?? ws.metrics?.completedTasks ?? ws.metrics?.completed ?? 0,
    inProgressTasks: ws.inProgressTasks ?? ws.metrics?.inProgressTasks ?? ws.metrics?.inProgress ?? 0,
    blockedTasks: ws.blockedTasks ?? ws.metrics?.blockedTasks ?? ws.metrics?.blocked ?? 0,
    progress: ws.progress ?? ws.metrics?.progress ?? ws.metrics?.completionPercentage ?? 0,
  }))

  const recentDeliverables =
    deliverables.recentDocuments || raw.recentDeliverables || []
  const recentSubmissions =
    deliverables.recentSubmissions || raw.recentSubmissions || []

  return {
    project: raw.project || null,
    trajectory: raw.healthStatus || raw.trajectory || 'HEALTHY',
    progress: overview.overallProgress ?? raw.progress ?? 0,
    tasks: {
      total: overview.totalTasks ?? raw.tasks?.total ?? 0,
      completed: overview.completedTasks ?? raw.tasks?.completed ?? 0,
      inProgress: overview.inProgressTasks ?? raw.tasks?.inProgress ?? 0,
      blocked: overview.blockedTasks ?? raw.tasks?.blocked ?? 0,
      todo: overview.todoTasks ?? raw.tasks?.todo ?? null,
      cancelled: overview.cancelledTasks ?? raw.tasks?.cancelled ?? 0,
      unassigned: overview.unassignedTasks ?? raw.tasks?.unassigned ?? 0,
      unassignedWorkstreamCount: overview.unassignedWorkstreamCount ?? 0,
    },
    workstreams,
    blockedTasks: blockedWork,
    unassignedTasks: unassignedList,
    recentDeliverables,
    recentSubmissions,
    deliverableCount:
      overview.deliverableCount ?? deliverables.deliverableCount ?? recentDeliverables.length,
    totalDocuments: overview.totalDocuments ?? recentDeliverables.length,
    recentActivities: raw.recentActivities || [],
  }
}

export const projectHealthApi = {
  getAllProjectsHealth: (params) =>
    apiClient.get(API_ENDPOINTS.PROJECT_HEALTH.ALL, { params }),

  getProjectHealth: (projectId) =>
    apiClient.get(API_ENDPOINTS.PROJECT_HEALTH.BY_PROJECT(projectId)),
}
