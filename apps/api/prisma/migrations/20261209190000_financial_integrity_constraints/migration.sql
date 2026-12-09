ALTER TABLE "JournalLine"
ADD CONSTRAINT "journal_line_non_negative_amounts"
CHECK ("debit" >= 0 AND "credit" >= 0);

ALTER TABLE "JournalLine"
ADD CONSTRAINT "journal_line_debit_or_credit"
CHECK (
    ("debit" > 0 AND "credit" = 0)
    OR
    ("credit" > 0 AND "debit" = 0)
);