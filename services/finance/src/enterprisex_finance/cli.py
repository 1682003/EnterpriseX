import argparse
import json
import sys
from pathlib import Path

from enterprisex_finance.knowledge import ingest_document
from enterprisex_finance.models import KnowledgeDocument
from enterprisex_finance.pipeline import export_result, process_csv


def main():

    parser = argparse.ArgumentParser(
        description="EnterpriseX Finance Processing CLI"
    )

    subparsers = parser.add_subparsers(dest="command", required=True)

    finance = subparsers.add_parser("process")
    finance.add_argument("--input", required=True)
    finance.add_argument("--output", default="data/output")

    knowledge = subparsers.add_parser("ingest")
    knowledge.add_argument("--input", required=True)
    knowledge.add_argument("--document-id", required=True)
    knowledge.add_argument("--title", required=True)
    knowledge.add_argument("--document-type", default="general")
    knowledge.add_argument("--chunk-size", type=int, default=800)
    knowledge.add_argument("--overlap", type=int, default=100)

    args = parser.parse_args()

    try:

        if args.command == "process":

            result = process_csv(args.input)
            paths = export_result(result, args.output)

            print(result.model_dump_json(indent=2))
            print("\nGenerated files:")

            for name, path in paths.items():
                print(f"{name}: {path}")

            return 1 if result.rejected_rows or result.unbalanced_journals else 0

        if args.command == "ingest":

            path = Path(args.input)

            if not path.exists():
                raise FileNotFoundError(f"Document not found: {path}")

            document = KnowledgeDocument(
                document_id=args.document_id,
                title=args.title,
                content=path.read_text(encoding="utf-8"),
                source=str(path),
                document_type=args.document_type,
            )

            chunks = ingest_document(
                document,
                chunk_size=args.chunk_size,
                overlap=args.overlap,
            )

            output = Path("data/knowledge")
            output.mkdir(parents=True, exist_ok=True)

            destination = output / f"{args.document_id}.json"

            destination.write_text(
                json.dumps(
                    [chunk.model_dump(mode="json") for chunk in chunks],
                    indent=2,
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )

            print(f"Document processed successfully: {len(chunks)} chunks")
            print(f"Output: {destination}")

            return 0

    except (OSError, ValueError, TypeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
