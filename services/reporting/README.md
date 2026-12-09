
## AI Service: Current Limitations

The current AI implementation is a deterministic local demonstration.

It currently supports:
- Keyword-based document retrieval.
- Organization-scoped retrieval from the PostgreSQL database.
- A deterministic mock AI answer generated from retrieved documents.
- Configurable result limits.

It does NOT currently provide:
- External LLM provider integration (OpenAI, Anthropic, etc.).
- Real embedding generation.
- Vector database or semantic similarity search.
- Production-grade AI-generated answers.

These capabilities are not claimed as completed features.
The current implementation is intended for local development,
testing, and demonstration.

