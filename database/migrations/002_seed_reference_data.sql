-- 002_seed_reference_data.sql
-- Reference data only (screens, system role, default department). The admin USER is created by `npm run seed`
-- so that no password hash is ever committed to source control.

-- Screens: ScreenKey is the contract with the API (requireAccess) and the UI (route guards). Do not rename.
MERGE dbo.Screens AS target
USING (VALUES
    (N'dashboard',        N'nav.dashboard',       N'/app/dashboard',        N'main',  10),
    (N'overview',         N'nav.overview',        N'/app/overview',         N'admin', 20),
    (N'users',            N'nav.users',           N'/app/users',            N'admin', 30),
    (N'roles',            N'nav.roles',           N'/app/roles',            N'admin', 40),
    (N'departments',      N'nav.departments',     N'/app/departments',      N'admin', 50),
    (N'role-departments', N'nav.roleDepartments', N'/app/role-departments', N'admin', 60),
    (N'screen-access',    N'nav.screenAccess',    N'/app/screen-access',    N'admin', 70),
    (N'audit-logs',       N'nav.auditLogs',       N'/app/audit-logs',       N'admin', 80)
) AS source (ScreenKey, NameKey, Route, MenuGroup, SortOrder)
ON target.ScreenKey = source.ScreenKey
WHEN NOT MATCHED BY TARGET THEN
    INSERT (ScreenKey, NameKey, Route, MenuGroup, SortOrder) VALUES (source.ScreenKey, source.NameKey, source.Route, source.MenuGroup, source.SortOrder);

IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE RoleName = N'Admin' AND IsDeleted = 0)
    INSERT INTO dbo.Roles (RoleName, Description, IsActive, IsSystem, CreatedBy)
    VALUES (N'Admin', N'System administrator with full access', 1, 1, N'system');

IF NOT EXISTS (SELECT 1 FROM dbo.Departments WHERE DepartmentName = N'IT' AND IsDeleted = 0)
    INSERT INTO dbo.Departments (DepartmentName, Description, IsActive, CreatedBy)
    VALUES (N'IT', N'Information Technology', 1, N'system');

INSERT INTO dbo.RoleDepartments (RoleId, DepartmentId, CreatedBy)
SELECT r.RoleId, d.DepartmentId, N'system'
FROM dbo.Roles r
CROSS JOIN dbo.Departments d
WHERE r.RoleName = N'Admin' AND r.IsDeleted = 0
  AND d.DepartmentName = N'IT' AND d.IsDeleted = 0
  AND NOT EXISTS (SELECT 1 FROM dbo.RoleDepartments rd WHERE rd.RoleId = r.RoleId AND rd.DepartmentId = d.DepartmentId);

INSERT INTO dbo.RoleScreenAccess (RoleId, ScreenId, CanRead, CanWrite, UpdatedBy)
SELECT r.RoleId, s.ScreenId, 1, 1, N'system'
FROM dbo.Roles r
CROSS JOIN dbo.Screens s
WHERE r.RoleName = N'Admin' AND r.IsDeleted = 0
  AND NOT EXISTS (SELECT 1 FROM dbo.RoleScreenAccess a WHERE a.RoleId = r.RoleId AND a.ScreenId = s.ScreenId);
