# Database Migration Review Checklist

- [ ] Migration has a descriptive name.
- [ ] Prisma schema matches migration SQL.
- [ ] Foreign keys and indexes are correct.
- [ ] Financial Decimal precision is appropriate.
- [ ] Existing data is preserved.
- [ ] Migration SQL has been reviewed.
- [ ] Prisma validation passes.
- [ ] Migration status has been checked.

Never delete persistent database volumes to resolve migration errors.
Never modify an already-applied migration; create a new migration.
