CREATE TABLE `transaction_audits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`receipt_number` text NOT NULL,
	`action` text NOT NULL,
	`changed_by` integer,
	`changed_by_name` text NOT NULL,
	`before_json` text NOT NULL,
	`after_json` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_transaction_audits_transaction_id` ON `transaction_audits` (`transaction_id`);