# Supabase

This directory contains the local configuration, ordered migrations, fictional seed data, and
rollback-based database tests. The [database verification guide](../docs/database-model.md)
documents the schema, local reset checks, and type comparison.

Keep local CLI state such as `.temp/` and files with secrets such as `functions/.env` out of Git.
Run database resets and load these fictional fixtures only in a local Supabase stack.
