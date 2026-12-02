/**
 * API Constants & Endpoints Configuration
 */

export const API_CONFIG = {
  BASE_URL:
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
    (typeof window !== 'undefined' ? '/api' : 'http://localhost:5000/api'),
  TIMEOUT: 30000,
  TOKEN_STORAGE_KEY: 'access_token',
  REFRESH_TOKEN_STORAGE_KEY: 'refresh_token',
  USER_STORAGE_KEY: 'user_profile',
}

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    REGISTER: '/auth/register',
    JOIN_REQUEST: '/auth/join-request',
    JOIN_REQUEST_STATUS: (id) => `/auth/join-request-status/${id}`,
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    ME: '/auth/me',
  },
  USERS: {
    BASE: '/users',
    BY_ID: (id) => `/users/${id}`,
    JOIN_REQUESTS: '/users/join-requests',
    APPROVE_JOIN_REQUEST: (id) => `/users/join-requests/${id}/approve`,
    REJECT_JOIN_REQUEST: (id) => `/users/join-requests/${id}/reject`,
  },
  ORGANIZATIONS: {
    BASE: '/organizations',
    BY_ID: (id) => `/organizations/${id}`,
  },
  DEPARTMENTS: {
    BASE: '/departments',
    BY_ID: (id) => `/departments/${id}`,
  },
  PROJECTS: {
    BASE: '/projects',
    BY_ID: (id) => `/projects/${id}`,
    MEMBERS: (id) => `/projects/${id}/members`,
  },
  TASKS: {
    BASE: '/tasks',
    BY_ID: (id) => `/tasks/${id}`,
    COMMENTS: (id) => `/tasks/${id}/comments`,
    ACTIVITIES: (id) => `/tasks/${id}/activities`,
    ATTACHMENTS: (id) => `/tasks/${id}/attachments`,
    OVERDUE: '/tasks/overdue',
  },
  ANALYTICS: {
    DASHBOARD: '/dashboard',
    TASKS: '/analytics/tasks',
    PROJECTS: '/analytics/projects',
    WORKLOAD: '/workload',
  },
  NOTIFICATIONS: {
    BASE: '/notifications',
    PREFERENCES: '/notifications/preferences',
  },
  SEARCH: {
    GLOBAL: '/search',
  },
  WORKSTREAMS: {
    BASE: (projectId) => `/projects/${projectId}/workstreams`,
    BY_ID: (id) => `/workstreams/${id}`,
    MEMBERS: (id) => `/workstreams/${id}/members`,
    MEMBER_BY_ID: (id, userId) => `/workstreams/${id}/members/${userId}`,
  },
  PROJECT_DOCUMENTS: {
    BASE: (projectId) => `/projects/${projectId}/documents`,
    BY_ID: (id) => `/project-documents/${id}`,
    DOWNLOAD: (id) => `/project-documents/${id}/download`,
  },
  TASK_SUBMISSIONS: {
    BASE: (taskId) => `/tasks/${taskId}/submissions`,
    BY_ID: (id) => `/task-submissions/${id}`,
    REVIEW: (id) => `/task-submissions/${id}/review`,
  },
  PROJECT_HEALTH: {
    ALL: '/project-health',
    BY_PROJECT: (projectId) => `/projects/${projectId}/health`,
  },
  CLIENT_INVITATIONS: {
    BASE: '/client-invitations',
    BY_ID: (id) => `/client-invitations/${id}`,
    REVOKE: (id) => `/client-invitations/${id}/revoke`,
    RESEND: (id) => `/client-invitations/${id}/resend`,
    VERIFY: (token) => `/auth/invitations/${token}`,
    ACCEPT: '/auth/invitations/accept',
  },
}
