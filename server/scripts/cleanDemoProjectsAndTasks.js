const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("../src/config/env");
const fs = require("fs");
const { Op } = require("sequelize");
const { sequelize, connectDatabase } = require("../src/config/database");
const {
  Project,
  ProjectMember,
  Task,
  TaskActivity,
  TaskComment,
  TaskAttachment,
  TaskSubmission,
  TaskSubmissionAttachment,
  TaskWorkstream,
  ProjectWorkstream,
  ProjectWorkstreamMember,
  ProjectDocument,
  ProjectActivity,
  ClientProjectAccess,
  ClientDeliverableFeedback,
  ClientPortalAuditLog,
  ClientInvitation,
  Notification,
  User,
  Organization,
  Department,
} = require("../src/models");

const cleanDemoProjectsAndTasks = async () => {
  try {
    await connectDatabase();
    console.log("Connected to database. Starting cleanup of demo projects and tasks...");

    // 1. Gather all file paths before deleting database records
    const taskAttachments = await TaskAttachment.findAll({ attributes: ["filePath"] });
    const projectDocuments = await ProjectDocument.findAll({ attributes: ["filePath"] });
    console.log(
      `Found ${taskAttachments.length} task attachments and ${projectDocuments.length} project documents.`
    );

    const transaction = await sequelize.transaction();

    try {
      // 2. Delete child relations of Task / TaskAttachment / TaskSubmission
      const deletedSubAtts = await TaskSubmissionAttachment.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedSubAtts} task submission attachments.`);

      const deletedSubmissions = await TaskSubmission.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedSubmissions} task submissions.`);

      const deletedTaskWorkstreams = await TaskWorkstream.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedTaskWorkstreams} task workstreams.`);

      const deletedAttachments = await TaskAttachment.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedAttachments} task attachments.`);

      const deletedComments = await TaskComment.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedComments} task comments.`);

      const deletedActivities = await TaskActivity.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedActivities} task activities.`);

      // 3. Delete Client feedback, audit logs, invitations, accesses referencing projects / documents
      const deletedFeedbacks = await ClientDeliverableFeedback.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedFeedbacks} client deliverable feedbacks.`);

      const deletedAuditLogs = await ClientPortalAuditLog.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedAuditLogs} client portal audit logs.`);

      const deletedDocuments = await ProjectDocument.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedDocuments} project documents.`);

      const deletedWorkstreamMembers = await ProjectWorkstreamMember.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedWorkstreamMembers} project workstream members.`);

      const deletedProjectActivities = await ProjectActivity.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedProjectActivities} project activities.`);

      const deletedWorkstreams = await ProjectWorkstream.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedWorkstreams} project workstreams.`);

      const deletedClientAccess = await ClientProjectAccess.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedClientAccess} client project accesses.`);

      const deletedInvitations = await ClientInvitation.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedInvitations} client invitations.`);

      // 4. Delete notifications associated with projects or tasks
      const deletedNotifications = await Notification.destroy({
        where: {
          [Op.or]: [
            { taskId: { [Op.ne]: null } },
            { projectId: { [Op.ne]: null } },
          ],
        },
        transaction,
      });
      console.log(`Deleted ${deletedNotifications} project/task notifications.`);

      // 5. Delete project members
      const deletedMembers = await ProjectMember.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedMembers} project members.`);

      // 6. Delete all tasks
      const deletedTasks = await Task.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedTasks} tasks.`);

      // 7. Delete all projects
      const deletedProjects = await Project.destroy({
        where: {},
        transaction,
      });
      console.log(`Deleted ${deletedProjects} projects.`);

      await transaction.commit();
      console.log("Database transaction committed successfully.");

      // 8. Clean up uploaded files recorded in database
      const allFileRecords = [...taskAttachments, ...projectDocuments];
      for (const rec of allFileRecords) {
        if (rec.filePath) {
          try {
            const resolvedPath = path.isAbsolute(rec.filePath)
              ? rec.filePath
              : path.resolve(__dirname, "..", rec.filePath);
            if (fs.existsSync(resolvedPath)) {
              fs.unlinkSync(resolvedPath);
              console.log(`Removed file: ${resolvedPath}`);
            }
          } catch (fileErr) {
            console.warn(`Could not delete file ${rec.filePath}:`, fileErr.message);
          }
        }
      }

      // 9. Clean up uploads directories
      const dirsToClean = [
        path.resolve(__dirname, "../uploads/tasks"),
        path.resolve(__dirname, "../uploads/test_phase18_3b"),
        path.resolve(__dirname, "../../uploads/project-documents"),
      ];

      for (const dir of dirsToClean) {
        if (fs.existsSync(dir)) {
          const files = fs.readdirSync(dir);
          for (const file of files) {
            const filePath = path.join(dir, file);
            try {
              if (fs.statSync(filePath).isFile()) {
                fs.unlinkSync(filePath);
                console.log(`Removed orphaned upload: ${filePath}`);
              }
            } catch (e) {
              console.warn(`Error removing ${filePath}:`, e.message);
            }
          }
        }
      }

      // 10. Verify remaining counts
      const [
        remainingProjects,
        remainingTasks,
        remainingUsers,
        remainingOrgs,
        remainingDepts,
      ] = await Promise.all([
        Project.count(),
        Task.count(),
        User.count(),
        Organization.count(),
        Department.count(),
      ]);

      console.log("\n================ Cleanup Summary ================");
      console.log(`Remaining projects in database: ${remainingProjects}`);
      console.log(`Remaining tasks in database:    ${remainingTasks}`);
      console.log(`Preserved users in database:     ${remainingUsers}`);
      console.log(`Preserved orgs in database:      ${remainingOrgs}`);
      console.log(`Preserved depts in database:     ${remainingDepts}`);
      console.log("=================================================\n");

      process.exit(0);
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  } catch (error) {
    console.error("Cleanup failed:", error);
    process.exit(1);
  }
};

cleanDemoProjectsAndTasks();
