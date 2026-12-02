const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const OrganizationJoinRequest = sequelize.define(
  "OrganizationJoinRequest",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },

    organizationId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "organizations",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },

    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },

    status: {
      type: DataTypes.ENUM("PENDING", "APPROVED", "REJECTED"),
      allowNull: false,
      defaultValue: "PENDING",
    },

    note: {
      type: DataTypes.STRING(300),
      allowNull: true,
    },

    reviewedBy: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "users",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "SET NULL",
    },

    reviewedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "organization_join_requests",
    timestamps: true,
    underscored: true,

    indexes: [
      {
        fields: ["organization_id", "status"],
      },
      {
        fields: ["user_id"],
      },
    ],
  }
);

module.exports = OrganizationJoinRequest;
