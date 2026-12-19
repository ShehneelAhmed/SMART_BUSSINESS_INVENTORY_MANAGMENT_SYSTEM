const express = require("express");
const roleController = require("../controllers/role.controller");
const authenticate = require("../middleware/authenticate.middleware");
const { authorizeRoles, authorizePermissions } = require("../middleware/authorize.middleware");
const validate = require("../middleware/validate.middleware");
const {
  roleIdParamSchema,
  createRoleSchema,
  updateRoleSchema,
} = require("../validations/role.validation");

const router = express.Router();

router.use(authenticate);

router.get("/", authorizePermissions("roles:read"), roleController.listRoles);

router.post(
  "/",
  authorizeRoles("admin"),
  validate({ body: createRoleSchema }),
  roleController.createRole
);

router.get(
  "/:id",
  authorizePermissions("roles:read"),
  validate({ params: roleIdParamSchema }),
  roleController.getRoleById
);

router.patch(
  "/:id",
  authorizeRoles("admin"),
  validate({ params: roleIdParamSchema, body: updateRoleSchema }),
  roleController.updateRole
);

router.delete(
  "/:id",
  authorizeRoles("admin"),
  validate({ params: roleIdParamSchema }),
  roleController.deleteRole
);

module.exports = router;
