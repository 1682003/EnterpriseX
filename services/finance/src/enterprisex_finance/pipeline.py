from decimal import Decimal
from pathlib import Path

import pandas as pd
from pydantic import ValidationError

from enterprisex_finance.models import (
    ProcessingIssue,
    ProcessingResult,
    TransactionRecord,
)
from enterprisex_finance.reconciliation import reconcile_journals

REQUIRED_COLUMNS = {
    "transaction_id",
    "journal_id",
    "transaction_date",
    "account_code",
    "description",
    "debit",
    "credit",
}


def process_dataframe(frame: pd.DataFrame) -> ProcessingResult:

    missing = REQUIRED_COLUMNS - set(frame.columns)

    if missing:
        raise ValueError(
            "Missing required columns: " + ", ".join(sorted(missing))
        )

    accepted: list[TransactionRecord] = []
    issues: list[ProcessingIssue] = []

    for index, row in frame.iterrows():
        row_number = int(index) + 2
        raw = row.where(pd.notna(row), None).to_dict()

        try:
            record = TransactionRecord.model_validate(raw)
            accepted.append(record)

        except (ValidationError, ValueError, TypeError) as exc:
            transaction_id = raw.get("transaction_id")

            issues.append(
                ProcessingIssue(
                    row_number=row_number,
                    transaction_id=(
                        str(transaction_id)
                        if transaction_id is not None
                        else None
                    ),
                    error=str(exc),
                )
            )

    journals = reconcile_journals(accepted)

    total_debit = sum(
        (record.debit for record in accepted),
        Decimal(0),
    )

    total_credit = sum(
        (record.credit for record in accepted),
        Decimal(0),
    )

    return ProcessingResult(
        total_rows=len(frame),
        accepted_rows=len(accepted),
        rejected_rows=len(issues),
        balanced_journals=sum(1 for journal in journals if journal.balanced),
        unbalanced_journals=sum(1 for journal in journals if not journal.balanced),
        total_debit=total_debit,
        total_credit=total_credit,
        issues=issues,
        journals=journals,
    )


def process_csv(input_path: str | Path) -> ProcessingResult:

    path = Path(input_path)

    if not path.exists():
        raise FileNotFoundError(f"Input file not found: {path}")

    frame = pd.read_csv(path, dtype=str, keep_default_na=False)

    return process_dataframe(frame)


def export_result(
    result: ProcessingResult,
    output_directory: str | Path,
) -> dict[str, str]:

    output = Path(output_directory)
    output.mkdir(parents=True, exist_ok=True)

    summary_path = output / "finance_summary.json"
    journals_path = output / "journal_reconciliation.csv"
    issues_path = output / "rejected_records.csv"

    summary_path.write_text(
        result.model_dump_json(indent=2),
        encoding="utf-8",
    )

    pd.DataFrame(
        [journal.model_dump(mode="json") for journal in result.journals]
    ).to_csv(journals_path, index=False)

    pd.DataFrame(
        [issue.model_dump(mode="json") for issue in result.issues],
        columns=["row_number", "transaction_id", "error"],
    ).to_csv(issues_path, index=False)

    return {
        "summary": str(summary_path),
        "journals": str(journals_path),
        "issues": str(issues_path),
    }
