const authService = require("../services/authService");
const organizationJoinRequestService = require("../services/organizationJoinRequestService");
const { sanitizeUser } = require("../utils/user");
const { User, Organization, Department } = require("../models");

const register = async (req, res, next) => {
  try {
    const result = await authService.register(req.body);

    return res.status(201).json({
      success: true,
      message: "Registration successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const refresh = async (req, res, next) => {
  try {
    const refreshToken = req.body.refreshToken;

    const result = await authService.refresh(refreshToken);

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const refreshToken = req.body.refreshToken;

    await authService.logout(refreshToken);

    return res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  } catch (error) {
    next(error);
  }
};

const me = async (req, res, next) => {
  try {
    const hydratedUser = await User.findByPk(req.user.id, {
      include: [
        {
          model: Organization,
          as: "organization",
          attributes: ["id", "name", "slug", "industry", "status"],
        },
        {
          model: Department,
          as: "department",
          attributes: ["id", "name", "code", "status"],
        },
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Authenticated user retrieved successfully.",
      data: {
        user: sanitizeUser(hydratedUser || req.user),
      },
    });
  } catch (error) {
    next(error);
  }
};

const submitJoinRequest = async (req, res, next) => {
  try {
    const result = await organizationJoinRequestService.submitJoinRequest(req.body);

    return res.status(201).json({
      success: true,
      message: `Registration request sent to ${result.organization.name} administrators for confirmation.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getJoinRequestStatus = async (req, res, next) => {
  try {
    const result = await organizationJoinRequestService.getJoinRequestStatus(
      req.params.requestId
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  submitJoinRequest,
  getJoinRequestStatus,
  login,
  refresh,
  logout,
  me,
};