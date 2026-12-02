const {
  TaskSubmission,
  TaskSubmissionAttachment,
  TaskAttachment,
  Task,
  TaskWorkstream,
  ProjectWorkstream,
  ProjectMember,
  Project,
  User,
  ProjectActivity,
} = require("../models");
const { verifyProjectAccess } = require("./workstreamService");
const taskActivityService = require("./taskActivityService");
const notificationService = require("./notificationService");

const MANAGEMENT_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "MANAGER",
  "TEAM_LEAD",
];

const createServiceError = (message, statusCode = 400, code = "SERVICE_ERROR") => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const verifyTaskAccess = async ({ organizationId, taskId, user }) => {
  const task = await Task.findByPk(taskId, {
    include: [
      {
        model: Project,
        as: "project",
        attributes: ["id", "organizationId", "name", "status"],
      },
    ],
  });

  if (!task) {
    throw createServiceError("Task not found.", 404, "TASK_NOT_FOUND");
  }

  if (task.organizationId !== organizationId) {
    throw createServiceError(
      "You do not have access to this task.",
      403,
      "CROSS_ORGANIZATION_ACCESS"
    );
  }

  await verifyProjectAccess({
    organizationId,
    projectId: task.projectId,
    user,
  });

  return task;
};

const createTaskSubmission = async ({
  organizationId,
  taskId,
  note,
  attachmentIds = [],
  files = [],
  user,
}) => {
  const task = await verifyTaskAccess({ organizationId, taskId, user });

  if (user && user.role === "VIEWER") {
    throw createServiceError(
      "Viewer role cannot submit work.",
      403,
      "FORBIDDEN"
    );
  }

  const isManagement = user && MANAGEMENT_ROLES.includes(user.role);
  const isAssignee = user && task.assignedTo === user.id;

  if (!isManagement && !isAssignee) {
    throw createServiceError(
      "You are not assigned to this task and cannot submit work.",
      403,
      "FORBIDDEN"
    );
  }

  if (task.status === "COMPLETED" || task.status === "CANCELLED") {
    throw createServiceError(
      `Cannot submit work for a ${task.status.toLowerCase()} task.`,
      400,
      "INVALID_TASK_STATUS_FOR_SUBMISSION"
    );
  }

  const submission = await TaskSubmission.create({
    organizationId,
    projectId: task.projectId,
    taskId: task.id,
    submittedBy: user.id,
    note: note.trim(),
    status: "SUBMITTED",
    submittedAt: new Date(),
  });

  const finalAttachmentIds = [...attachmentIds];

  if (files && files.length > 0) {
    for (const file of files) {
      const attachment = await TaskAttachment.create({
        organizationId,
        projectId: task.projectId,
        taskId: task.id,
        uploadedBy: user.id,
        originalName: file.originalname,
        storedName: file.filename,
        filePath: file.path,
        mimeType: file.mimetype,
        fileSize: file.size,
      });
      finalAttachmentIds.push(attachment.id);
    }
  }

  if (finalAttachmentIds.length > 0) {
    const uniqueIds = [...new Set(finalAttachmentIds)];
    for (const attachmentId of uniqueIds) {
      const validAttachment = await TaskAttachment.findOne({
        where: {
          id: attachmentId,
          taskId: task.id,
          organizationId,
        },
      });

      if (validAttachment) {
        await TaskSubmissionAttachment.findOrCreate({
          where: {
            submissionId: submission.id,
            attachmentId: validAttachment.id,
          },
          defaults: {
            organizationId,
            submissionId: submission.id,
            attachmentId: validAttachment.id,
          },
        });
      }
    }
  }

  await ProjectActivity.create({
    organizationId,
    projectId: task.projectId,
    userId: user.id,
    action: "WORK_SUBMITTED",
    description: `Submitted work for task "${task.title}"`,
    metadata: {
      submissionId: submission.id,
      taskId: task.id,
      taskTitle: task.title,
      attachmentCount: finalAttachmentIds.length,
    },
  }).catch((err) => console.error("Failed to log activity:", err));

  await taskActivityService
    .createTaskActivity({
      task,
      userId: user.id,
      action: "TASK_STATUS_CHANGED",
      description: `Submitted work deliverables for task "${task.title}".`,
      metadata: {
        event: "WORK_SUBMITTED",
        submissionId: submission.id,
        attachmentCount: finalAttachmentIds.length,
      },
    })
    .catch((err) => console.error("Failed to log task submission activity:", err));

  const submissionRecipients = [];
  if (task.createdBy) {
    submissionRecipients.push(task.createdBy);
  }

  const taskWsLink = await TaskWorkstream.findOne({
    where: { taskId: task.id },
    attributes: ["workstreamId"],
  });
  if (taskWsLink?.workstreamId) {
    const ws = await ProjectWorkstream.findByPk(taskWsLink.workstreamId, {
      attributes: ["leadUserId"],
    });
    if (ws?.leadUserId) {
      submissionRecipients.push(ws.leadUserId);
    }
  }

  if (submissionRecipients.length === 0) {
    const projectManagers = await ProjectMember.findAll({
      where: {
        projectId: task.projectId,
        role: "PROJECT_MANAGER",
      },
      attributes: ["userId"],
    });
    for (const pm of projectManagers) {
      submissionRecipients.push(pm.userId);
    }
  }

  await notificationService.createTaskNotifications({
    task,
    actorId: user.id,
    recipientIds: submissionRecipients,
    type: "TASK_STATUS_CHANGED",
    title: "Work Submitted",
    message: `${user.firstName || "A team member"} submitted work for task "${task.title}".`,
    metadata: {
      event: "WORK_SUBMITTED",
      submissionId: submission.id,
    },
  });

  return getTaskSubmissionById({
    organizationId,
    submissionId: submission.id,
    user,
  });
};

const getTaskSubmissions = async ({ organizationId, taskId, user }) => {
  await verifyTaskAccess({ organizationId, taskId, user });

  const submissions = await TaskSubmission.findAll({
    where: {
      taskId,
      organizationId,
    },
    include: [
      {
        model: User,
        as: "submitter",
        attributes: [
          "id",
          "firstName",
          "lastName",
          "email",
          "role",
        ],
      },
      {
        model: User,
        as: "reviewer",
        attributes: [
          "id",
          "firstName",
          "lastName",
          "email",
          "role",
        ],
      },
      {
        model: TaskAttachment,
        as: "attachments",
        through: { attributes: [] },
      },
    ],
    order: [
      ["submittedAt", "DESC"],
      ["createdAt", "DESC"],
      ["id", "DESC"],
    ],
  });

  return submissions;
};

const getTaskSubmissionById = async ({
  organizationId,
  submissionId,
  user,
}) => {
  const submission = await TaskSubmission.findByPk(submissionId, {
    include: [
      {
        model: User,
        as: "submitter",
        attributes: [
          "id",
          "firstName",
          "lastName",
          "email",
          "role",
        ],
      },
      {
        model: User,
        as: "reviewer",
        attributes: [
          "id",
          "firstName",
          "lastName",
          "email",
          "role",
        ],
      },
      {
        model: TaskAttachment,
        as: "attachments",
        through: { attributes: [] },
      },
    ],
  });

  if (!submission) {
    throw createServiceError(
      "Task submission not found.",
      404,
      "SUBMISSION_NOT_FOUND"
    );
  }

  if (submission.organizationId !== organizationId) {
    throw createServiceError(
      "You do not have access to this submission.",
      403,
      "CROSS_ORGANIZATION_ACCESS"
    );
  }

  await verifyProjectAccess({
    organizationId,
    projectId: submission.projectId,
    user,
  });

  return submission;
};

const reviewTaskSubmission = async ({
  organizationId,
  submissionId,
  status,
  reviewNote,
  user,
}) => {
  const submission = await TaskSubmission.findByPk(submissionId, {
    include: [
      {
        model: Task,
        as: "task",
      },
    ],
  });

  if (!submission) {
    throw createServiceError(
      "Task submission not found.",
      404,
      "SUBMISSION_NOT_FOUND"
    );
  }

  if (submission.organizationId !== organizationId) {
    throw createServiceError(
      "You do not have access to this submission.",
      403,
      "CROSS_ORGANIZATION_ACCESS"
    );
  }

  if (user && !MANAGEMENT_ROLES.includes(user.role)) {
    throw createServiceError(
      "Only management users can review submissions.",
      403,
      "FORBIDDEN"
    );
  }

  if (submission.status !== "SUBMITTED") {
    throw createServiceError(
      `This submission has already been reviewed (${submission.status}).`,
      400,
      "SUBMISSION_ALREADY_REVIEWED"
    );
  }

  const previousTaskStatus = submission.task ? submission.task.status : null;
  const didCompleteTask =
    status === "APPROVED" &&
    Boolean(submission.task) &&
    previousTaskStatus !== "COMPLETED";

  submission.status = status;
  submission.reviewedBy = user.id;
  submission.reviewNote = reviewNote ? reviewNote.trim() : null;
  submission.reviewedAt = new Date();
  await submission.save();

  if (didCompleteTask) {
    submission.task.status = "COMPLETED";
    submission.task.completedAt = new Date();
    await submission.task.save();
  }

  await ProjectActivity.create({
    organizationId,
    projectId: submission.projectId,
    userId: user.id,
    action: "SUBMISSION_REVIEWED",
    description: `Reviewed submission as ${status} for task "${submission.task?.title || "Task"}"`,
    metadata: {
      submissionId: submission.id,
      status,
    },
  }).catch((err) => console.error("Failed to log activity:", err));

  if (submission.task) {
    await taskActivityService
      .createTaskActivity({
        task: submission.task,
        userId: user.id,
        action: didCompleteTask ? "TASK_COMPLETED" : "TASK_STATUS_CHANGED",
        description: didCompleteTask
          ? `Approved submission and marked task "${submission.task.title}" COMPLETED.`
          : `Reviewed deliverable submission as ${status.replace("_", " ")} for task "${submission.task.title}".`,
        metadata: {
          event: "SUBMISSION_REVIEWED",
          submissionId: submission.id,
          status,
          ...(didCompleteTask ? { from: previousTaskStatus, to: "COMPLETED" } : {}),
        },
      })
      .catch((err) => console.error("Failed to log task review activity:", err));
  }

  if (submission.task) {
    const reviewRecipients = [submission.submittedBy];
    if (didCompleteTask && submission.task.assignedTo) {
      reviewRecipients.push(submission.task.assignedTo);
    }

    await notificationService.createTaskNotifications({
      task: submission.task,
      actorId: user.id,
      recipientIds: reviewRecipients,
      type: didCompleteTask ? "TASK_COMPLETED" : "TASK_STATUS_CHANGED",
      title: didCompleteTask
        ? "Submission Approved & Task Completed"
        : status === "APPROVED"
          ? "Submission Approved"
          : "Submission Revision Required",
      message: didCompleteTask
        ? `Your submission for task "${submission.task.title}" was approved and the task is now COMPLETED.`
        : `Your submission for task "${submission.task.title}" was marked as ${status.replace("_", " ")}.`,
      metadata: {
        event: "SUBMISSION_REVIEWED",
        submissionId: submission.id,
        status,
      },
    });
  }

  return getTaskSubmissionById({
    organizationId,
    submissionId: submission.id,
    user,
  });
};

module.exports = {
  createTaskSubmission,
  getTaskSubmissions,
  getTaskSubmissionById,
  reviewTaskSubmission,
};
