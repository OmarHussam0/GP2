USE DentalClinicDB_dev;

IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE username = N'admin')
    INSERT INTO dbo.users (username, full_name, password_hash)
    VALUES (N'admin', N'المدير العام', N'Admin123!');

DECLARE @userId BIGINT = (SELECT id FROM dbo.users WHERE username = N'admin');
DECLARE @roleId BIGINT = (SELECT id FROM dbo.roles WHERE code = N'Admin');

IF NOT EXISTS (SELECT 1 FROM dbo.user_roles WHERE user_id = @userId AND role_id = @roleId)
    INSERT INTO dbo.user_roles (user_id, role_id) VALUES (@userId, @roleId);

SELECT u.username, u.full_name, r.name_ar
FROM dbo.users u
JOIN dbo.user_roles ur ON ur.user_id = u.id
JOIN dbo.roles r ON r.id = ur.role_id
WHERE u.username = N'admin';
