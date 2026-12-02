const crypto = require("crypto");

const { User, RefreshToken, Organization, Department, OrganizationJoinRequest } = require("../models");
const { hashPassword, comparePassword } = require("../utils/password");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} = require("../utils/jwt");
const { sanitizeUser } = require("../utils/user");

const USER_PROFILE_INCLUDES = [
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
];

const loadUserWithProfile = async (userId) => {
  return User.findByPk(userId, {
    include: USER_PROFILE_INCLUDES,
  });
};

const REFRESH_TOKEN_EXPIRES_IN_DAYS = 7;

const hashRefreshToken = (refreshToken) => {
  return crypto
    .createHash("sha256")
    .update(refreshToken)
    .digest("hex");
};

const getRefreshTokenExpiryDate = () => {
  const expiresAt = new Date();

  expiresAt.setDate(
    expiresAt.getDate() + REFRESH_TOKEN_EXPIRES_IN_DAYS
  );

  return expiresAt;
};

const createTokenPayload = (user) => {
  return {
    id: user.id,
    role: user.role,
    organizationId: user.organizationId,
  };
};

const createAuthenticationTokens = async (user) => {
  const payload = createTokenPayload(user);

  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);

  const refreshTokenHash = hashRefreshToken(refreshToken);

  await RefreshToken.create({
    userId: user.id,
    token: refreshTokenHash,
    expiresAt: getRefreshTokenExpiryDate(),
  });

  return {
    accessToken,
    refreshToken,
  };
};

const register = async ({
  firstName,
  lastName,
  email,
  password,
  organizationId = null,
  departmentId = null,
  organizationName = null,
  role = "EMPLOYEE",
}) => {
  if (role && role.toString().trim().toUpperCase() === "CLIENT") {
    const error = new Error("Public registration is not permitted for client accounts.");
    error.statusCode = 400;
    error.code = "CLIENT_REGISTRATION_FORBIDDEN";
    throw error;
  }

  const existingUser = await User.findOne({
    where: {
      email,
    },
  });

  if (existingUser) {
    const error = new Error(
      "Unable to register with the provided information."
    );
    error.statusCode = 409;
    error.code = "EMAIL_ALREADY_EXISTS";

    throw error;
  }

  const hashedPassword = await hashPassword(password);

  let finalOrgId = organizationId;

  // Auto-create or link organization if organizationName is provided,
  // or provision a personal workspace so newly registered users never lack organizationId.
  if (!finalOrgId) {
    const trimmedOrgName =
      organizationName && organizationName.trim()
        ? organizationName.trim()
        : `${firstName} ${lastName} Workspace`.trim();
    const baseSlug = trimmedOrgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

    if (organizationName && organizationName.trim()) {
      const slug = baseSlug || `org-${Date.now()}`;
      let org = await Organization.findOne({ where: { slug } });
      if (!org) {
        org = await Organization.create({
          name: trimmedOrgName,
          slug,
          status: "ACTIVE",
        });
      }
      finalOrgId = org.id;
    } else {
      const uniqueSlug = `${baseSlug || "workspace"}-${crypto.randomBytes(4).toString("hex")}`;
      const org = await Organization.create({
        name: trimmedOrgName,
        slug: uniqueSlug,
        status: "ACTIVE",
      });
      finalOrgId = org.id;
    }
  }

  // Public registration always assigns standard EMPLOYEE role.
  // Administrative privileges must be granted by an existing Admin in the workspace.
  const user = await User.create({
    firstName,
    lastName,
    email,
    password: hashedPassword,
    organizationId: finalOrgId,
    departmentId,
    role: "EMPLOYEE",
    status: "ACTIVE",
  });

  const tokens = await createAuthenticationTokens(user);
  const hydratedUser = (await loadUserWithProfile(user.id)) || user;

  return {
    user: sanitizeUser(hydratedUser),
    ...tokens,
  };
};

const login = async ({ email, password }) => {
  const user = await User.findOne({
    where: {
      email,
    },
    include: USER_PROFILE_INCLUDES,
  });

  if (!user) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    error.code = "INVALID_CREDENTIALS";

    throw error;
  }

  const passwordMatches = await comparePassword(
    password,
    user.password
  );

  if (!passwordMatches) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    error.code = "INVALID_CREDENTIALS";

    throw error;
  }

  if (user.status !== "ACTIVE") {
    const latestJoinRequest = await OrganizationJoinRequest.findOne({
      where: { userId: user.id },
      order: [["createdAt", "DESC"]],
    });

    if (latestJoinRequest?.status === "PENDING") {
      const error = new Error(
        "Your registration is pending administrator confirmation."
      );
      error.statusCode = 403;
      error.code = "ACCOUNT_PENDING_APPROVAL";
      throw error;
    }

    if (latestJoinRequest?.status === "REJECTED" && !user.organizationId) {
      const error = new Error(
        "Your organization join request was declined by an administrator."
      );
      error.statusCode = 403;
      error.code = "ACCOUNT_REQUEST_REJECTED";
      throw error;
    }

    const error = new Error("Your account is not active.");
    error.statusCode = 403;
    error.code = "ACCOUNT_NOT_ACTIVE";

    throw error;
  }

  user.lastLoginAt = new Date();

  await user.save();

  const tokens = await createAuthenticationTokens(user);

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
};

const refresh = async (refreshToken) => {
  if (!refreshToken) {
    const error = new Error("Refresh token is required.");
    error.statusCode = 401;
    error.code = "REFRESH_TOKEN_REQUIRED";

    throw error;
  }

  let decoded;

  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (error) {
    const authError = new Error(
      "Invalid or expired refresh token."
    );
    authError.statusCode = 401;
    authError.code = "INVALID_REFRESH_TOKEN";

    throw authError;
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);

  const storedToken = await RefreshToken.findOne({
    where: {
      token: refreshTokenHash,
    },
  });

  if (!storedToken) {
    const error = new Error(
      "Invalid or expired refresh token."
    );
    error.statusCode = 401;
    error.code = "INVALID_REFRESH_TOKEN";

    throw error;
  }

  if (storedToken.revokedAt) {
    const error = new Error(
      "Refresh token has been revoked."
    );
    error.statusCode = 401;
    error.code = "REFRESH_TOKEN_REVOKED";

    throw error;
  }

  if (storedToken.expiresAt <= new Date()) {
    const error = new Error(
      "Refresh token has expired."
    );
    error.statusCode = 401;
    error.code = "REFRESH_TOKEN_EXPIRED";

    throw error;
  }

  if (storedToken.userId !== decoded.id) {
    const error = new Error("Invalid refresh token.");
    error.statusCode = 401;
    error.code = "INVALID_REFRESH_TOKEN";

    throw error;
  }

  const user = await loadUserWithProfile(decoded.id);

  if (!user) {
    const error = new Error(
      "User account no longer exists."
    );
    error.statusCode = 401;
    error.code = "USER_NOT_FOUND";

    throw error;
  }

  if (user.status !== "ACTIVE") {
    const error = new Error(
      "Your account is not active."
    );
    error.statusCode = 403;
    error.code = "ACCOUNT_NOT_ACTIVE";

    throw error;
  }

  storedToken.revokedAt = new Date();

  await storedToken.save();

  const tokens = await createAuthenticationTokens(user);

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
};

const logout = async (refreshToken) => {
  if (!refreshToken) {
    return;
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);

  await RefreshToken.update(
    {
      revokedAt: new Date(),
    },
    {
      where: {
        token: refreshTokenHash,
        revokedAt: null,
      },
    }
  );
};

module.exports = {
  register,
  login,
  refresh,
  logout,
};