from collections import defaultdict
from decimal import Decimal

from enterprisex_finance.models import JournalSummary, TransactionRecord


def reconcile_journals(
    records: list[TransactionRecord],
    tolerance: Decimal = Decimal("0.01"),
) -> list[JournalSummary]:

    grouped = defaultdict(list)

    for record in records:
        grouped[(record.journal_id, record.currency)].append(record)

    summaries = []

    for (journal_id, currency), entries in sorted(grouped.items()):
        debit = sum((entry.debit for entry in entries), Decimal(0))
        credit = sum((entry.credit for entry in entries), Decimal(0))

        difference = abs(debit - credit)

        summaries.append(
            JournalSummary(
                journal_id=journal_id,
                currency=currency,
                total_debit=debit,
                total_credit=credit,
                difference=difference,
                balanced=difference <= tolerance,
                transaction_count=len(entries),
            )
        )

    return summaries


def validate_balanced_journals(
    summaries: list[JournalSummary],
) -> None:

    unbalanced = [
        summary.journal_id
        for summary in summaries
        if not summary.balanced
    ]

    if unbalanced:
        raise ValueError(
            "Unbalanced journals detected: " + ", ".join(unbalanced)
        )
