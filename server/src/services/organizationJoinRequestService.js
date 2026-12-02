const { fn, col, where } = require("sequelize");

const {
  sequelize,
  User,
  Organization,
  Department,
  OrganizationJoinRequest,
} = require("../models");
const { hashPassword } = require("../utils/password");
const { sanitizeUser } = require("../utils/user");

const createServiceError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

const normalizeSlug = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

const resolveActiveOrganization = async (identifier) => {
  const trimmed = String(identifier || "").trim();
  if (!trimmed) {
    throw createServiceError(
      "Organization name or code is required.",
      400,
      "ORGANIZATION_IDENTIFIER_REQUIRED"
    );
  }

  // Match case-insensitive organization name first (oldest canonical org wins)
  let organization = await Organization.findOne({
    where: where(fn("LOWER", col("name")), trimmed.toLowerCase()),
    order: [["createdAt", "ASC"]],
  });

  if (!organization) {
    const slug = normalizeSlug(trimmed);
    if (slug) {
      organization = await Organization.findOne({
        where: { slug },
        order: [["createdAt", "ASC"]],
      });
    }
  }

  if (!organization) {
    throw createServiceError(
      "Organization not found. Verify the organization name or code with your administrator.",
      404,
      "ORGANIZATION_NOT_FOUND"
    );
  }

  if (organization.status !== "ACTIVE") {
    throw createServiceError(
      "This organization is not currently accepting new members.",
      409,
      "ORGANIZATION_NOT_ACTIVE"
    );
  }

  return organization;
};

const buildJoinRequestIncludes = () => [
  {
    model: User,
    as: "user",
    attributes: [
      "id",
      "firstName",
      "lastName",
      "email",
      "role",
      "status",
      "organizationId",
      "departmentId",
      "createdAt",
    ],
  },
  {
    model: Organization,
    as: "organization",
    attributes: ["id", "name", "slug"],
  },
  {
    model: User,
    as: "reviewer",
    attributes: ["id", "firstName", "lastName", "email"],
  },
];

const submitJoinRequest = async ({
  firstName,
  lastName,
  email,
  password,
  organizationIdentifier,
  note = null,
  role,
}) => {
  if (role && role.toString().trim().toUpperCase() === "CLIENT") {
    throw createServiceError(
      "Public registration is not permitted for client accounts.",
      400,
      "CLIENT_REGISTRATION_FORBIDDEN"
    );
  }

  const organization = await resolveActiveOrganization(organizationIdentifier);

  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    throw createServiceError(
      "An account with this email already exists.",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const hashedPassword = await hashPassword(password);

  const result = await sequelize.transaction(async (transaction) => {
    const user = await User.create(
      {
        firstName,
        lastName,
        email,
        password: hashedPassword,
        organizationId: null,
        departmentId: null,
        role: "EMPLOYEE",
        status: "INACTIVE",
      },
      { transaction }
    );

    const joinRequest = await OrganizationJoinRequest.create(
      {
        organizationId: organization.id,
        userId: user.id,
        status: "PENDING",
        note: note && note.trim() ? note.trim() : null,
      },
      { transaction }
    );

    return { user, joinRequest };
  });

  return {
    pendingApproval: true,
    requestId: result.joinRequest.id,
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
    },
    user: sanitizeUser(result.user),
  };
};

const getJoinRequestStatus = async (requestId) => {
  const joinRequest = await OrganizationJoinRequest.findByPk(requestId, {
    attributes: ["id", "status", "reviewedAt"],
    include: [
      {
        model: Organization,
        as: "organization",
        attributes: ["name"],
      },
    ],
  });

  if (!joinRequest) {
    throw createServiceError("Registration request not found.", 404, "JOIN_REQUEST_NOT_FOUND");
  }

  return {
    requestId: joinRequest.id,
    status: joinRequest.status,
    organizationName: joinRequest.organization?.name || null,
    reviewedAt: joinRequest.reviewedAt,
  };
};

const listJoinRequests = async (currentUser, { status } = {}) => {
  if (!currentUser || !["SUPER_ADMIN", "ADMIN"].includes(currentUser.role)) {
    throw createServiceError(
      "Only administrators can manage registration requests.",
      403,
      "FORBIDDEN"
    );
  }

  const baseWhere = {};
  if (currentUser.role !== "SUPER_ADMIN") {
    if (!currentUser.organizationId) {
      throw createServiceError(
        "Administrator organization is required.",
        403,
        "ORGANIZATION_REQUIRED"
      );
    }
    baseWhere.organizationId = currentUser.organizationId;
  }

  const listWhere = { ...baseWhere };
  if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) {
    listWhere.status = status;
  }

  const [joinRequests, pendingCount] = await Promise.all([
    OrganizationJoinRequest.findAll({
      where: listWhere,
      include: buildJoinRequestIncludes(),
      order: [["createdAt", "DESC"]],
    }),
    OrganizationJoinRequest.count({
      where: { ...baseWhere, status: "PENDING" },
    }),
  ]);

  return {
    joinRequests,
    pendingCount,
  };
};

const approveJoinRequest = async (
  requestId,
  currentUser,
  { role = "EMPLOYEE", departmentId = null } = {}
) => {
  if (!currentUser || !["SUPER_ADMIN", "ADMIN"].includes(currentUser.role)) {
    throw createServiceError(
      "Only administrators can confirm registration requests.",
      403,
      "FORBIDDEN"
    );
  }

  const targetRole = role || "EMPLOYEE";
  if (targetRole === "CLIENT") {
    throw createServiceError(
      "Client accounts must be provisioned through Client Invitations.",
      400,
      "INVALID_APPROVAL_ROLE"
    );
  }

  if (targetRole === "SUPER_ADMIN" && currentUser.role !== "SUPER_ADMIN") {
    throw createServiceError(
      "Only Super Administrators can assign the Super Administrator role.",
      403,
      "FORBIDDEN"
    );
  }

  const joinRequest = await OrganizationJoinRequest.findByPk(requestId, {
    include: buildJoinRequestIncludes(),
  });

  if (!joinRequest) {
    throw createServiceError("Registration request not found.", 404, "JOIN_REQUEST_NOT_FOUND");
  }

  if (
    currentUser.role !== "SUPER_ADMIN" &&
    joinRequest.organizationId !== currentUser.organizationId
  ) {
    throw createServiceError(
      "You do not have access to registration requests outside your organization.",
      403,
      "CROSS_ORGANIZATION_ACCESS"
    );
  }

  if (joinRequest.status !== "PENDING") {
    throw createServiceError(
      `This registration request has already been ${joinRequest.status.toLowerCase()}.`,
      409,
      "JOIN_REQUEST_ALREADY_PROCESSED"
    );
  }

  if (departmentId) {
    const dept = await Department.findByPk(departmentId);
    if (!dept || dept.organizationId !== joinRequest.organizationId) {
      throw createServiceError(
        "Department does not belong to this organization.",
        400,
        "DEPARTMENT_ORGANIZATION_MISMATCH"
      );
    }
  }

  await sequelize.transaction(async (transaction) => {
    const applicant = await User.findByPk(joinRequest.userId, { transaction });
    if (!applicant) {
      throw createServiceError("Applicant user account not found.", 404, "USER_NOT_FOUND");
    }

    await applicant.update(
      {
        organizationId: joinRequest.organizationId,
        departmentId: departmentId || null,
        role: targetRole,
        status: "ACTIVE",
      },
      { transaction }
    );

    await joinRequest.update(
      {
        status: "APPROVED",
        reviewedBy: currentUser.id,
        reviewedAt: new Date(),
      },
      { transaction }
    );
  });

  const updated = await OrganizationJoinRequest.findByPk(requestId, {
    include: buildJoinRequestIncludes(),
  });

  return {
    joinRequest: updated,
    user: updated?.user ? sanitizeUser(updated.user) : null,
  };
};

const rejectJoinRequest = async (requestId, currentUser) => {
  if (!currentUser || !["SUPER_ADMIN", "ADMIN"].includes(currentUser.role)) {
    throw createServiceError(
      "Only administrators can decline registration requests.",
      403,
      "FORBIDDEN"
    );
  }

  const joinRequest = await OrganizationJoinRequest.findByPk(requestId, {
    include: buildJoinRequestIncludes(),
  });

  if (!joinRequest) {
    throw createServiceError("Registration request not found.", 404, "JOIN_REQUEST_NOT_FOUND");
  }

  if (
    currentUser.role !== "SUPER_ADMIN" &&
    joinRequest.organizationId !== currentUser.organizationId
  ) {
    throw createServiceError(
      "You do not have access to registration requests outside your organization.",
      403,
      "CROSS_ORGANIZATION_ACCESS"
    );
  }

  if (joinRequest.status !== "PENDING") {
    throw createServiceError(
      `This registration request has already been ${joinRequest.status.toLowerCase()}.`,
      409,
      "JOIN_REQUEST_ALREADY_PROCESSED"
    );
  }

  await joinRequest.update({
    status: "REJECTED",
    reviewedBy: currentUser.id,
    reviewedAt: new Date(),
  });

  const updated = await OrganizationJoinRequest.findByPk(requestId, {
    include: buildJoinRequestIncludes(),
  });

  return { joinRequest: updated };
};

module.exports = {
  submitJoinRequest,
  getJoinRequestStatus,
  listJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
};
