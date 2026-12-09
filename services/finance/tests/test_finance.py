from decimal import Decimal

import pandas as pd
import pytest
from pydantic import ValidationError

from enterprisex_finance.knowledge import ingest_document, normalize_text
from enterprisex_finance.models import KnowledgeDocument, TransactionRecord
from enterprisex_finance.pipeline import process_dataframe
from enterprisex_finance.reconciliation import (
    reconcile_journals,
    validate_balanced_journals,
)


def transaction(**overrides):

    data = {
        "transaction_id": "TX-001",
        "journal_id": "J-001",
        "transaction_date": "2026-12-01",
        "account_code": "1000",
        "description": "Test transaction",
        "debit": "100.00",
        "credit": "0",
        "currency": "INR",
    }

    data.update(overrides)

    return TransactionRecord.model_validate(data)


def test_valid_transaction():

    record = transaction()

    assert record.debit == Decimal("100.00")
    assert record.credit == Decimal("0.00")


def test_rejects_negative_amount():

    with pytest.raises(ValidationError):
        transaction(debit="-10")


def test_rejects_both_debit_and_credit():

    with pytest.raises(ValidationError):
        transaction(debit="100", credit="100")


def test_rejects_zero_transaction():

    with pytest.raises(ValidationError):
        transaction(debit="0", credit="0")


def test_rejects_more_than_two_decimal_places():

    with pytest.raises(ValidationError):
        transaction(debit="10.123")


def test_balanced_journal():

    records = [
        transaction(transaction_id="TX-1", debit="100", credit="0"),
        transaction(
            transaction_id="TX-2",
            account_code="2000",
            debit="0",
            credit="100",
        ),
    ]

    summaries = reconcile_journals(records)

    assert len(summaries) == 1
    assert summaries[0].balanced is True
    assert summaries[0].total_debit == Decimal("100.00")
    assert summaries[0].total_credit == Decimal("100.00")


def test_unbalanced_journal():

    records = [
        transaction(transaction_id="TX-1", debit="100", credit="0"),
        transaction(
            transaction_id="TX-2",
            debit="0",
            credit="90",
        ),
    ]

    summaries = reconcile_journals(records)

    assert summaries[0].balanced is False

    with pytest.raises(ValueError):
        validate_balanced_journals(summaries)


def test_currency_separates_journals():

    records = [
        transaction(currency="INR"),
        transaction(
            transaction_id="TX-2",
            currency="USD",
            debit="0",
            credit="100",
        ),
    ]

    summaries = reconcile_journals(records)

    assert len(summaries) == 2


def test_dataframe_accepts_valid_balanced_entries():

    frame = pd.DataFrame([
        {
            "transaction_id": "TX-1",
            "journal_id": "J-1",
            "transaction_date": "2026-12-01",
            "account_code": "1000",
            "description": "Debit entry",
            "debit": "500",
            "credit": "0",
        },
        {
            "transaction_id": "TX-2",
            "journal_id": "J-1",
            "transaction_date": "2026-12-01",
            "account_code": "2000",
            "description": "Credit entry",
            "debit": "0",
            "credit": "500",
        },
    ])

    result = process_dataframe(frame)

    assert result.accepted_rows == 2
    assert result.rejected_rows == 0
    assert result.balanced_journals == 1


def test_dataframe_rejects_invalid_entry():

    frame = pd.DataFrame([
        {
            "transaction_id": "TX-1",
            "journal_id": "J-1",
            "transaction_date": "2026-12-01",
            "account_code": "1000",
            "description": "Invalid entry",
            "debit": "-500",
            "credit": "0",
        }
    ])

    result = process_dataframe(frame)

    assert result.accepted_rows == 0
    assert result.rejected_rows == 1


def test_missing_csv_columns_rejected():

    frame = pd.DataFrame([{"transaction_id": "TX-1"}])

    with pytest.raises(ValueError):
        process_dataframe(frame)


def test_text_normalization():

    result = normalize_text("Finance   Policy\r\n\r\n\r\nAccounts")

    assert result == "Finance Policy\n\nAccounts"


def test_knowledge_document_chunking():

    document = KnowledgeDocument(
        document_id="DOC-001",
        title="Finance Policy",
        content="Finance policy information. " * 100,
        source="finance-policy.txt",
        document_type="policy",
        metadata={"department": "finance"},
    )

    chunks = ingest_document(
        document,
        chunk_size=200,
        overlap=30,
    )

    assert len(chunks) > 1
    assert chunks[0].document_id == "DOC-001"
    assert chunks[0].document_type == "policy"
    assert chunks[0].metadata["department"] == "finance"
    assert len({chunk.chunk_id for chunk in chunks}) == len(chunks)


def test_empty_knowledge_document_rejected():

    with pytest.raises(ValidationError):
        document = KnowledgeDocument(
            document_id="DOC-002",
            title="Empty document",
            content="   ",
            source="empty.txt",
        )

        ingest_document(document)


def test_invalid_chunk_parameters_rejected():

    document = KnowledgeDocument(
        document_id="DOC-003",
        title="Policy",
        content="A valid document.",
        source="policy.txt",
    )

    with pytest.raises(ValueError):
        ingest_document(document, chunk_size=100, overlap=100)
