const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");
const { Op } = require("sequelize");

const { sequelize } = require("./config/database");
const {
  Organization,
  Project,
  Task,
  ProjectWorkstream,
  ProjectDocument,
} = require("./models");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const organizationRoutes = require("./routes/organizationRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const projectRoutes = require("./routes/projectRoutes");
const projectMemberRoutes = require("./routes/projectMemberRoutes");
const taskRoutes = require("./routes/taskRoutes");
const taskActivityRoutes = require("./routes/taskActivityRoutes");
const taskCommentRoutes = require("./routes/taskCommentRoutes");
const taskAttachmentRoutes = require("./routes/taskAttachmentRoutes");
const overdueTaskRoutes = require("./routes/overdueTaskRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const taskAnalyticsRoutes = require("./routes/taskAnalyticsRoutes");
const projectAnalyticsRoutes = require("./routes/projectAnalyticsRoutes");
const workloadRoutes = require("./routes/workloadRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const notificationPreferenceRoutes = require("./routes/notificationPreferenceRoutes");
const globalSearchRoutes = require("./routes/globalSearchRoutes");
const workstreamRoutes = require("./routes/workstreamRoutes");
const projectDocumentRoutes = require("./routes/projectDocumentRoutes");
const taskSubmissionRoutes = require("./routes/taskSubmissionRoutes");
const projectHealthRoutes = require("./routes/projectHealthRoutes");
const clientRoutes = require("./routes/clientRoutes");
const clientInvitationRoutes = require("./routes/clientInvitationRoutes");

const {
  errorHandler,
} = require("./middleware/errorMiddleware");

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", "http://localhost:5000", "http://127.0.0.1:5000"],
      },
    },
  })
);

const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow same-host localhost/127.0.0.1 when served locally
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  })
);

app.use(cookieParser());

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

app.get("/api/health", async (req, res) => {
  try {
    await sequelize.authenticate();
    return res.status(200).json({
      success: true,
      message: "SB Pvt. Ltd. API is running",
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(503).json({
      success: false,
      message: "Database connection unavailable",
      status: "degraded",
      database: "disconnected",
      timestamp: new Date().toISOString(),
    });
  }
});

/*
 * Public non-PII aggregate metrics for the landing interface preview.
 * Exposes only aggregate counts — never tenant names, user profiles, or task titles.
 */
app.get("/api/public/overview", async (req, res, next) => {
  try {
    const now = new Date();
    const activeStatuses = ["TODO", "IN_PROGRESS", "BLOCKED"];

    const [
      totalOrganizations,
      totalProjects,
      activeProjects,
      publishedProjects,
      totalTasks,
      todoTasks,
      inProgressTasks,
      blockedTasks,
      completedTasks,
      overdueTasks,
      totalWorkstreams,
      totalDeliverables,
    ] = await Promise.all([
      Organization.count({ where: { status: "ACTIVE" } }),
      Project.count(),
      Project.count({ where: { status: "ACTIVE" } }),
      Project.count({ where: { publicationStatus: "PUBLISHED" } }),
      Task.count(),
      Task.count({ where: { status: "TODO" } }),
      Task.count({ where: { status: "IN_PROGRESS" } }),
      Task.count({ where: { status: "BLOCKED" } }),
      Task.count({ where: { status: "COMPLETED" } }),
      Task.count({
        where: {
          status: { [Op.in]: activeStatuses },
          dueDate: { [Op.lt]: now, [Op.ne]: null },
        },
      }),
      ProjectWorkstream.count(),
      ProjectDocument.count({ where: { isClientVisible: true } }),
    ]);

    const completionRate =
      totalTasks > 0 ? Number(((completedTasks / totalTasks) * 100).toFixed(1)) : 0;

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          organizations: totalOrganizations,
          projects: {
            total: totalProjects,
            active: activeProjects,
            published: publishedProjects,
          },
          tasks: {
            total: totalTasks,
            todo: todoTasks,
            inProgress: inProgressTasks,
            blocked: blockedTasks,
            completed: completedTasks,
            overdue: overdueTasks,
            completionRate,
          },
          workstreams: totalWorkstreams,
          deliverables: totalDeliverables,
          updatedAt: now.toISOString(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/client", clientRoutes);
app.use("/api/client-invitations", clientInvitationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/organizations", organizationRoutes);
app.use("/api/departments", departmentRoutes);

/*
 * Global search is mounted before dynamic task routes.
 * The endpoint is isolated under /api/search, so it
 * does not conflict with /tasks/:taskId.
 */
app.use(
  "/api/search",
  globalSearchRoutes
);

/*
 * Overdue task routes must be mounted before the
 * generic task routes because taskRoutes contains
 * dynamic routes such as /tasks/:taskId.
 */
app.use("/api", overdueTaskRoutes);

app.use("/api", taskRoutes);
app.use("/api", taskActivityRoutes);
app.use("/api", taskCommentRoutes);
app.use("/api", taskAttachmentRoutes);
app.use("/api", taskSubmissionRoutes);
app.use("/api", workstreamRoutes);
app.use("/api", projectDocumentRoutes);
app.use("/api", projectHealthRoutes);

app.use("/api/projects", projectRoutes);
app.use("/api/projects", projectMemberRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use(
  "/api/analytics/tasks",
  taskAnalyticsRoutes
);

app.use(
  "/api/analytics/projects",
  projectAnalyticsRoutes
);

app.use("/api/workload", workloadRoutes);

/*
 * Notification preference routes must be mounted BEFORE the
 * generic notification routes because notificationRoutes
 * contains a dynamic route /:notificationId that would
 * intercept GET /notifications/preferences as notificationId='preferences'.
 */
app.use(
  "/api/notifications/preferences",
  notificationPreferenceRoutes
);

app.use(
  "/api/notifications",
  notificationRoutes
);



/*
 * Serve built frontend SPA assets (client/dist) when available so the project
 * can be served as a unified dynamic full-stack application.
 */
const clientDistDir = path.resolve(__dirname, "../../client/dist");
const clientIndexFile = path.join(clientDistDir, "index.html");

if (fs.existsSync(clientIndexFile)) {
  app.use(
    express.static(clientDistDir, {
      index: false,
      maxAge: process.env.NODE_ENV === "production" ? "1d" : 0,
    })
  );

  app.use((req, res, next) => {
    if (
      req.method === "GET" &&
      !req.path.startsWith("/api") &&
      req.accepts("html")
    ) {
      return res.sendFile(clientIndexFile);
    }
    return next();
  });
}

/*
 * Catch-all 404 handler for unmatched API/unknown routes.
 * Must be registered after all valid routes and SPA fallback, before errorHandler.
 */
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Resource not found: ${req.method} ${req.originalUrl}`,
    code: "ROUTE_NOT_FOUND",
  });
});

app.use(errorHandler);

module.exports = app;