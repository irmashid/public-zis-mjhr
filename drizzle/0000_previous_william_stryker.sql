CREATE TABLE `transaction_muzakkis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`transaction_id` integer NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`receipt_number` text NOT NULL,
	`hijri_year` text NOT NULL,
	`zakat_type` text NOT NULL,
	`muzakki_count` integer NOT NULL,
	`zakat_money_amount` integer DEFAULT 0 NOT NULL,
	`zakat_rice_amount` real DEFAULT 0 NOT NULL,
	`infaq_amount` integer DEFAULT 0 NOT NULL,
	`total_money_due` integer DEFAULT 0 NOT NULL,
	`amount_paid` integer DEFAULT 0 NOT NULL,
	`change_amount` integer DEFAULT 0 NOT NULL,
	`officer_id` integer,
	`officer_name` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`officer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_receipt_number_unique` ON `transactions` (`receipt_number`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`username` text NOT NULL,
	`password_hash` text NOT NULL,
	`full_name` text NOT NULL,
	`role` text DEFAULT 'petugas' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);--> statement-breakpoint
CREATE TABLE `zakat_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`hijri_year` text NOT NULL,
	`money_per_muzakki` integer NOT NULL,
	`rice_per_muzakki` real NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
