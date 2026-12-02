const express = require("express");

const authController = require("../controllers/authController");
const clientInvitationController = require("../controllers/clientInvitationController");
const { authenticate } = require("../middleware/authMiddleware");
const {
  loginRateLimiter,
  registerRateLimiter,
  refreshRateLimiter,
  invitationRateLimiter,
} = require("../middleware/rateLimitMiddleware");

const {
  validateRegister,
  validateLogin,
  validateJoinRequest,
} = require("../validators/authValidator");
const {
  validateUuidParam,
} = require("../validators/userValidator");
const {
  validateAcceptInvitation,
} = require("../validators/clientInvitationValidator");

const router = express.Router();

const validateRequest = (validator) => {
  return (req, res, next) => {
    const { error, value } = validator(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        code: "VALIDATION_ERROR",
        errors: error.details.map((detail) => ({
          field: detail.path.join("."),
          message: detail.message,
        })),
      });
    }

    req.body = value;

    next();
  };
};

/*
 * Authentication Routes
 */

router.post(
  "/register",
  registerRateLimiter,
  validateRequest(validateRegister),
  authController.register
);

router.post(
  "/join-request",
  registerRateLimiter,
  validateRequest(validateJoinRequest),
  authController.submitJoinRequest
);

router.get(
  "/join-request-status/:requestId",
  invitationRateLimiter,
  (req, res, next) => {
    const { error, value } = validateUuidParam(req.params.requestId);
    if (error) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID.",
        code: "INVALID_REQUEST_ID",
      });
    }
    req.params.requestId = value;
    next();
  },
  authController.getJoinRequestStatus
);

router.post(
  "/login",
  loginRateLimiter,
  validateRequest(validateLogin),
  authController.login
);

router.post(
  "/refresh",
  refreshRateLimiter,
  authController.refresh
);

router.post("/logout", authController.logout);

router.get("/me", authenticate, authController.me);

/*
 * Client Invitation Public Endpoints
 */
router.get(
  "/invitations/:token",
  invitationRateLimiter,
  clientInvitationController.verifyInvitation
);

router.post(
  "/invitations/accept",
  invitationRateLimiter,
  validateRequest(validateAcceptInvitation),
  clientInvitationController.acceptInvitation
);

module.exports = router;