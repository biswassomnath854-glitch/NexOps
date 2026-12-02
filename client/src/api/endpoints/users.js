import apiClient from '../client'
import { API_ENDPOINTS } from '@/constants/api'

export const usersApi = {
  getUsers: (params) => apiClient.get(API_ENDPOINTS.USERS.BASE, { params }),
  getUserById: (userId) => apiClient.get(API_ENDPOINTS.USERS.BY_ID(userId)),
  createUser: (data) => apiClient.post(API_ENDPOINTS.USERS.BASE, data),
  updateUser: (userId, data) => apiClient.patch(API_ENDPOINTS.USERS.BY_ID(userId), data),
  updateUserStatus: (userId, data) => apiClient.patch(`${API_ENDPOINTS.USERS.BY_ID(userId)}/status`, data),
  deleteUser: (userId) => apiClient.delete(API_ENDPOINTS.USERS.BY_ID(userId)),
  getJoinRequests: (params) => apiClient.get(API_ENDPOINTS.USERS.JOIN_REQUESTS, { params }),
  approveJoinRequest: (requestId, data) =>
    apiClient.post(API_ENDPOINTS.USERS.APPROVE_JOIN_REQUEST(requestId), data),
  rejectJoinRequest: (requestId) =>
    apiClient.post(API_ENDPOINTS.USERS.REJECT_JOIN_REQUEST(requestId)),
}
