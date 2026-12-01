UPDATE `users`
SET `permission` = 1,
    `updated_at` = unixepoch()
WHERE `openid` = '235454122';
--> statement-breakpoint
UPDATE `info` SET `value` = '5' WHERE `key` = 'migration_version';
