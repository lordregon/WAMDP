-- Who created a group (the "created by" column of the groups list).
-- Nullable: groups that already exist have no recorded creator, and the column is set to NULL if the
-- creating user is deleted (the group itself must survive).
ALTER TABLE `groups` ADD COLUMN `created_by_id` VARCHAR(191) NULL;

CREATE INDEX `groups_created_by_id_idx` ON `groups`(`created_by_id`);

ALTER TABLE `groups` ADD CONSTRAINT `groups_created_by_id_fkey`
  FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
