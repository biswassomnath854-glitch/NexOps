const express = require("express");

const {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  deleteUser,
  getJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
} = require("../controllers/userController");

const { authenticate } = require("../middleware/authMiddleware");
const { authorize } = require("../middleware/authorizationMiddleware");

const {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
  approveJoinRequestSchema,
  validateUuidParam,
} = require("../validators/userValidator");

const router = express.Router();

const validateBody = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        code: "VALIDATION_ERROR",
        errors: error.details.map((detail) => ({
          field: detail.path.join(".") || "body",
          message: detail.message,
        })),
      });
    }

    req.body = value;
    next();
  };
};

const validateUserId = (req, res, next) => {
  const { error, value } = validateUuidParam(req.params.userId);

  if (error) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID.",
      code: "INVALID_USER_ID",
      errors: error.details.map((detail) => ({
        field: "userId",
        message: detail.message,
      })),
    });
  }

  req.params.userId = value;
  next();
};

const validateRequestId = (req, res, next) => {
  const { error, value } = validateUuidParam(req.params.requestId);

  if (error) {
    return res.status(400).json({
      success: false,
      message: "Invalid join request ID.",
      code: "INVALID_REQUEST_ID",
    });
  }

  req.params.requestId = value;
  next();
};

router.use(
  authenticate,
  authorize("SUPER_ADMIN", "ADMIN")
);

router.get("/", getUsers);

router.get("/join-requests", getJoinRequests);

router.post(
  "/join-requests/:requestId/approve",
  validateRequestId,
  validateBody(approveJoinRequestSchema),
  approveJoinRequest
);

router.post(
  "/join-requests/:requestId/reject",
  validateRequestId,
  rejectJoinRequest
);

router.get(
  "/:userId",
  validateUserId,
  getUserById
);

router.post(
  "/",
  validateBody(createUserSchema),
  createUser
);

router.patch(
  "/:userId",
  validateUserId,
  validateBody(updateUserSchema),
  updateUser
);

router.patch(
  "/:userId/status",
  validateUserId,
  validateBody(updateUserStatusSchema),
  updateUserStatus
);

router.delete(
  "/:userId",
  validateUserId,
  deleteUser
);

module.exports = router;