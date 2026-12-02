const userService = require("../services/userService");
const organizationJoinRequestService = require("../services/organizationJoinRequestService");

const getUsers = async (req, res, next) => {
  try {
    const users = await userService.findAllUsers(req.user);

    return res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: {
        users,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const user = await userService.findUserById(
      req.params.userId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "User retrieved successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

const createUser = async (req, res, next) => {
  try {
    const user = await userService.createUser(
      req.body,
      req.user
    );

    return res.status(201).json({
      success: true,
      message: "User created successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const user = await userService.updateUser(
      req.params.userId,
      req.body,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "User updated successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const user = await userService.updateUserStatus(
      req.params.userId,
      req.body.status,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "User status updated successfully.",
      data: {
        user,
      },
    });
  } catch (error) {
    next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const result = await userService.deleteUser(
      req.params.userId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "User deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getJoinRequests = async (req, res, next) => {
  try {
    const result = await organizationJoinRequestService.listJoinRequests(
      req.user,
      { status: req.query.status }
    );

    return res.status(200).json({
      success: true,
      message: "Join requests retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const approveJoinRequest = async (req, res, next) => {
  try {
    const result = await organizationJoinRequestService.approveJoinRequest(
      req.params.requestId,
      req.user,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "User confirmed and added to organization.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const rejectJoinRequest = async (req, res, next) => {
  try {
    const result = await organizationJoinRequestService.rejectJoinRequest(
      req.params.requestId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "Join request declined.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  deleteUser,
  getJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
};