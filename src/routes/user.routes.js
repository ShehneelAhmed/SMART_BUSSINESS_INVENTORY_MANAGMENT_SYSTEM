const express = require("express");
const userController = require("../controllers/user.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizeRoles, authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  idParamSchema,
  listUsersQuerySchema,
  createUserSchema,
  putUserSchema,
  patchUserSchema,
  updateUserStatusSchema,
  assignUserRolesSchema,
} = require("../validations/user.validation");

const router = express.Router();

router.use(authenticate);

router.get(
  "/",
  authorizePermissions("users:read"),
  validate({ query: listUsersQuerySchema }),
  userController.listUsers
);

router.post(
  "/",
  authorizeRoles("admin"),
  validate({ body: createUserSchema }),
  userController.createUser
);

router.get(
  "/:id",
  validate({ params: idParamSchema }),
  userController.getUserById
);

router.put(
  "/:id",
  authorizeRoles("admin"),
  validate({ params: idParamSchema, body: putUserSchema }),
  userController.updateUser
);

router.patch(
  "/:id",
  authorizeRoles("admin"),
  validate({ params: idParamSchema, body: patchUserSchema }),
  userController.updateUser
);

router.patch(
  "/:id/status",
  authorizeRoles("admin"),
  validate({ params: idParamSchema, body: updateUserStatusSchema }),
  userController.updateUserStatus
);

router.put(
  "/:id/roles",
  authorizeRoles("admin"),
  validate({ params: idParamSchema, body: assignUserRolesSchema }),
  userController.assignUserRoles
);

router.delete(
  "/:id",
  authorizeRoles("admin"),
  validate({ params: idParamSchema }),
  userController.deleteUser
);

module.exports = router;
