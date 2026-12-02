const clientInvitationService = require("../services/clientInvitationService");

const resolveClientOrigin = (req) => {
  const originHeader = req.get("origin");
  if (originHeader) return originHeader;
  const host = req.get("host");
  if (host) return `${req.protocol}://${host}`;
  return undefined;
};

const createInvitation = async (req, res, next) => {
  try {
    const result = await clientInvitationService.createInvitation(
      { ...req.body, clientOrigin: resolveClientOrigin(req) },
      req.user
    );

    return res.status(201).json({
      success: true,
      message: "Client invitation created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getInvitations = async (req, res, next) => {
  try {
    const invitations = await clientInvitationService.getInvitations(
      req.query,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "Client invitations retrieved successfully.",
      data: {
        invitations,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getInvitationById = async (req, res, next) => {
  try {
    const invitation = await clientInvitationService.getInvitationById(
      req.params.invitationId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "Client invitation retrieved successfully.",
      data: {
        invitation,
      },
    });
  } catch (error) {
    next(error);
  }
};

const revokeInvitation = async (req, res, next) => {
  try {
    const invitation = await clientInvitationService.revokeInvitation(
      req.params.invitationId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: "Client invitation revoked successfully.",
      data: {
        invitation,
      },
    });
  } catch (error) {
    next(error);
  }
};

const resendInvitation = async (req, res, next) => {
  try {
    const result = await clientInvitationService.resendInvitation(
      req.params.invitationId,
      req.user,
      resolveClientOrigin(req)
    );

    return res.status(200).json({
      success: true,
      message: "Client invitation link reissued successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const verifyInvitation = async (req, res, next) => {
  try {
    const verification = await clientInvitationService.verifyInvitationToken(
      req.params.token
    );

    return res.status(200).json({
      success: true,
      valid: true,
      invitation: {
        email: verification.email,
        organizationName: verification.organizationName,
        projectName: verification.projectName,
        expiresAt: verification.expiresAt,
        accountExists: Boolean(verification.accountExists),
      },
    });
  } catch (error) {
    next(error);
  }
};

const acceptInvitation = async (req, res, next) => {
  try {
    const result = await clientInvitationService.acceptInvitation(req.body);

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createInvitation,
  getInvitations,
  getInvitationById,
  revokeInvitation,
  resendInvitation,
  verifyInvitation,
  acceptInvitation,
};
