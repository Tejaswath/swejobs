"""Static checks for the per-user limits migration (there is no local Postgres to run it in).

The guard that matters: every table a signed-in user may insert into must carry the limit
trigger, so a table added later without limits fails this test.
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "supabase" / "migrations"
LIMITS = MIGRATIONS / "20261216120000_per_user_limits.sql"
POLICY_RE = re.compile(r"create policy\s+(\"[^\"]*\"|\S+)\s+on\s+(?:public\.)?(\w+)(.*?);", re.I | re.S)
DROP_RE = re.compile(r"drop policy\s+(?:if exists\s+)?(\"[^\"]*\"|\S+)\s+on\s+(?:public\.)?(\w+)", re.I)


def _user_insert_tables() -> set[str]:
    """Public tables whose current policies let anon/authenticated insert rows."""
    live: dict[tuple[str, str], str] = {}
    for path in sorted(MIGRATIONS.glob("*.sql")):
        sql = path.read_text(encoding="utf-8")
        events = [(m.start(), "drop", m) for m in DROP_RE.finditer(sql)]
        events += [(m.start(), "create", m) for m in POLICY_RE.finditer(sql)]
        for _, kind, match in sorted(events, key=lambda item: item[0]):
            key = (match.group(2).lower(), match.group(1).strip('"'))
            if kind == "drop":
                live.pop(key, None)
            else:
                live[key] = match.group(3)
    tables: set[str] = set()
    for (table, _), body in live.items():
        command = re.search(r"\bfor\s+(\w+)", body, re.I)
        # storage.objects (parsed as "storage") is limited by its own upload policy.
        if table != "storage" and (command is None or command.group(1).upper() in ("INSERT", "ALL")):
            tables.add(table)
    return tables


class PerUserLimitsMigrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.sql = LIMITS.read_text(encoding="utf-8")

    def test_every_user_writable_table_has_the_limit_trigger(self) -> None:
        self.assertIn("FOR EACH ROW EXECUTE FUNCTION public.enforce_user_row_limits(%s, %s)", self.sql)
        limited = set(re.findall(r"\('(\w+)',\s*\d+,\s*\d+\)", self.sql))
        missing = _user_insert_tables() - limited
        self.assertEqual(missing, set(), f"tables users can insert into without limits: {sorted(missing)}")

    def test_relevance_labels_is_no_longer_writable_by_users(self) -> None:
        self.assertNotIn("relevance_labels", _user_insert_tables())

    def test_limits_only_apply_to_end_user_requests(self) -> None:
        self.assertIn("current_user NOT IN ('anon', 'authenticated')", self.sql)

    def test_updates_that_do_not_grow_a_row_are_never_blocked(self) -> None:
        self.assertIn("new_bytes > octet_length(row_to_json(OLD)::TEXT)", self.sql)

    def test_resume_uploads_are_capped_per_user(self) -> None:
        upload_policy = re.search(r'CREATE POLICY "Users can upload own resume files".*?;', self.sql, re.S)
        self.assertIsNotNone(upload_policy)
        self.assertIn("public.my_resume_file_count() < 20", upload_policy.group(0))
        self.assertRegex(self.sql, r"REVOKE ALL ON FUNCTION public\.my_resume_file_count\(\) FROM PUBLIC, anon")


if __name__ == "__main__":
    unittest.main()
