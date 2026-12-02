const {
  TaskComment,
  Task,
  User,
} = require("../models");

const taskActivityService = require("./taskActivityService");

const MANAGEMENT_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "MANAGER",
  "TEAM_LEAD",
];

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const createServiceError = (
  message,
  statusCode,
  code
) => {
  const error = new Error(message);

  error.statusCode = statusCode;
  error.code = code;

  return error;
};

const validatePagination = (
  page,
  limit
) => {
  const normalizedPage = Number(page);
  const normalizedLimit = Number(limit);

  if (
    !Number.isInteger(normalizedPage) ||
    normalizedPage < 1
  ) {
    throw createServiceError(
      "Page must be a positive integer.",
      400,
      "INVALID_PAGE"
    );
  }

  if (
    !Number.isInteger(normalizedLimit) ||
    normalizedLimit < 1 ||
    normalizedLimit > MAX_LIMIT
  ) {
    throw createServiceError(
      `Limit must be an integer between 1 and ${MAX_LIMIT}.`,
      400,
      "INVALID_LIMIT"
    );
  }

  return {
    page: normalizedPage,
    limit: normalizedLimit,
  };
};

const isManagementUser = (user) => {
  return MANAGEMENT_ROLES.includes(user.role);
};

const getTaskContext = async ({
  organizationId,
  projectId,
  taskId,
}) => {
  return Task.findOne({
    where: {
      id: taskId,
      organizationId,
      projectId,
    },
  });
};

const createTaskComment = async ({
  organizationId,
  projectId,
  taskId,
  userId,
  userRole = null,
  content,
}) => {
  let resolvedRole = userRole;
  if (!resolvedRole) {
    const commenter = await User.findByPk(userId, { attributes: ["id", "role"] });
    resolvedRole = commenter?.role || null;
  }

  if (resolvedRole === "VIEWER") {
    throw createServiceError(
      "Viewer users do not have permission to comment on tasks.",
      403,
      "COMMENT_CREATE_FORBIDDEN"
    );
  }

  const task = await getTaskContext({
    organizationId,
    projectId,
    taskId,
  });

  if (!task) {
    const error = new Error("Task not found.");
    error.statusCode = 404;
    error.code = "TASK_NOT_FOUND";
    throw error;
  }

  const comment = await TaskComment.create({
    organizationId,
    projectId,
    taskId,
    userId,
    content: content.trim(),
  });

  await taskActivityService.createTaskActivity({
    task,
    userId,
    action: "COMMENT_CREATED",
    description: `A comment was added to task "${task.title}".`,
    metadata: {
      commentId: comment.id,
      contentLength: comment.content.length,
    },
  });

  return getTaskCommentById({
    organizationId,
    projectId,
    taskId,
    commentId: comment.id,
  });
};

const getTaskComments = async ({
  organizationId,
  projectId,
  taskId,
  page = DEFAULT_PAGE,
  limit = DEFAULT_LIMIT,
}) => {
  const task = await getTaskContext({
    organizationId,
    projectId,
    taskId,
  });

  if (!task) {
    const error = new Error("Task not found.");
    error.statusCode = 404;
    error.code = "TASK_NOT_FOUND";
    throw error;
  }

  const {
    page: normalizedPage,
    limit: normalizedLimit,
  } = validatePagination(
    page,
    limit
  );

  const offset =
    (normalizedPage - 1) *
    normalizedLimit;

  const { count, rows } =
    await TaskComment.findAndCountAll({
      where: {
        organizationId,
        projectId,
        taskId,
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: [
            "id",
            "firstName",
            "lastName",
            "email",
            "role",
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: normalizedLimit,
      offset,
    });

  return {
    comments: rows,
    pagination: {
      page: normalizedPage,
      limit: normalizedLimit,
      totalItems: count,
      totalPages: Math.ceil(
        count / normalizedLimit
      ),
    },
  };
};

const getTaskCommentById = async ({
  organizationId,
  projectId,
  taskId,
  commentId,
}) => {
  const task = await getTaskContext({
    organizationId,
    projectId,
    taskId,
  });

  if (!task) {
    const error = new Error("Task not found.");
    error.statusCode = 404;
    error.code = "TASK_NOT_FOUND";
    throw error;
  }

  const comment = await TaskComment.findOne({
    where: {
      id: commentId,
      organizationId,
      projectId,
      taskId,
    },
    include: [
      {
        model: User,
        as: "user",
        attributes: [
          "id",
          "firstName",
          "lastName",
          "email",
          "role",
        ],
      },
    ],
  });

  if (!comment) {
    const error = new Error("Comment not found.");
    error.statusCode = 404;
    error.code = "COMMENT_NOT_FOUND";
    throw error;
  }

  return comment;
};

const updateTaskComment = async ({
  organizationId,
  projectId,
  taskId,
  commentId,
  content,
  user,
}) => {
  const task = await getTaskContext({
    organizationId,
    projectId,
    taskId,
  });

  if (!task) {
    const error = new Error("Task not found.");
    error.statusCode = 404;
    error.code = "TASK_NOT_FOUND";
    throw error;
  }

  const comment = await TaskComment.findOne({
    where: {
      id: commentId,
      organizationId,
      projectId,
      taskId,
    },
  });

  if (!comment) {
    const error = new Error("Comment not found.");
    error.statusCode = 404;
    error.code = "COMMENT_NOT_FOUND";
    throw error;
  }

  if (user.role === "VIEWER") {
    const error = new Error(
      "Viewers do not have permission to update comments."
    );
    error.statusCode = 403;
    error.code = "COMMENT_UPDATE_FORBIDDEN";
    throw error;
  }

  if (!isManagementUser(user) && comment.userId !== user.id) {
    const error = new Error(
      "You can only update comments that you created."
    );
    error.statusCode = 403;
    error.code = "COMMENT_OWNERSHIP_REQUIRED";
    throw error;
  }

  comment.content = content.trim();

  await comment.save();

  await taskActivityService.createTaskActivity({
    task,
    userId: user.id,
    action: "COMMENT_UPDATED",
    description: `A comment was updated on task "${task.title}".`,
    metadata: {
      commentId: comment.id,
      contentLength: comment.content.length,
    },
  });

  return getTaskCommentById({
    organizationId,
    projectId,
    taskId,
    commentId,
  });
};

const deleteTaskComment = async ({
  organizationId,
  projectId,
  taskId,
  commentId,
  user,
}) => {
  const task = await getTaskContext({
    organizationId,
    projectId,
    taskId,
  });

  if (!task) {
    const error = new Error("Task not found.");
    error.statusCode = 404;
    error.code = "TASK_NOT_FOUND";
    throw error;
  }

  const comment = await TaskComment.findOne({
    where: {
      id: commentId,
      organizationId,
      projectId,
      taskId,
    },
  });

  if (!comment) {
    const error = new Error("Comment not found.");
    error.statusCode = 404;
    error.code = "COMMENT_NOT_FOUND";
    throw error;
  }

  if (user.role === "VIEWER") {
    const error = new Error(
      "Viewers do not have permission to delete comments."
    );
    error.statusCode = 403;
    error.code = "COMMENT_DELETE_FORBIDDEN";
    throw error;
  }

  if (!isManagementUser(user) && comment.userId !== user.id) {
    const error = new Error(
      "You can only delete comments that you created."
    );
    error.statusCode = 403;
    error.code = "COMMENT_OWNERSHIP_REQUIRED";
    throw error;
  }

  const deletedComment = {
    id: comment.id,
    organizationId: comment.organizationId,
    projectId: comment.projectId,
    taskId: comment.taskId,
    userId: comment.userId,
    content: comment.content,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };

  const contentLength = comment.content.length;

  await comment.destroy();

  await taskActivityService.createTaskActivity({
    task,
    userId: user.id,
    action: "COMMENT_DELETED",
    description: `A comment was deleted from task "${task.title}".`,
    metadata: {
      commentId: deletedComment.id,
      contentLength,
    },
  });

  return deletedComment;
};

module.exports = {
  createTaskComment,
  getTaskComments,
  getTaskCommentById,
  updateTaskComment,
  deleteTaskComment,
};