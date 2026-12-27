CREATE INDEX `idx_transaction_muzakkis_transaction_id` ON `transaction_muzakkis` (`transaction_id`);--> statement-breakpoint
CREATE INDEX `idx_transactions_hijri_year_created_at` ON `transactions` (`hijri_year`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_transactions_zakat_type` ON `transactions` (`zakat_type`);