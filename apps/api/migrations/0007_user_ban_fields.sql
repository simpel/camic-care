ALTER TABLE `user` ADD COLUMN `banned` integer DEFAULT false;
ALTER TABLE `user` ADD COLUMN `banReason` text;
ALTER TABLE `user` ADD COLUMN `banExpires` integer;
