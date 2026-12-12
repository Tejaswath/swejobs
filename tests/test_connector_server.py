import asyncio
import sys
import unittest
from pathlib import Path
from unittest import mock

try:
    from mcp import Client, StdioServerParameters
except ImportError:  # connector-only dependency, not installed in the pipeline's CI
    raise unittest.SkipTest("mcp is a connector-only dependency")

from connector import server as server_module

REPO = Path(__file__).resolve().parents[1]
TOOLS = {
    "find_jobs", "get_job", "get_candidate", "tailor_cv", "open_in_overleaf",
    "collect_overleaf_pdf", "write_cover_letter", "create_gmail_draft", "mark_applied",
}


def run(coro):
    return asyncio.run(coro)


class ServerTests(unittest.TestCase):
    def test_lists_every_tool_with_hints_and_both_prompts(self):
        async def listing():
            async with Client(server_module.server) as client:
                return await client.list_tools(), await client.list_prompts()

        tools, prompts = run(listing())
        self.assertEqual({tool.name for tool in tools.tools}, TOOLS)
        read_only = {tool.name for tool in tools.tools if tool.annotations and tool.annotations.read_only_hint}
        self.assertEqual(read_only, {"find_jobs", "get_job", "get_candidate"})
        self.assertEqual({prompt.name for prompt in prompts.prompts}, {"prepare_application", "email_recruiter"})

    def test_tool_calls_reach_the_plain_functions(self):
        sentinel = object()

        def fake_get_job(deps, job_id):
            self.assertIs(deps, sentinel)
            return {"ok": True, "job": {"job_id": job_id}}

        async def call():
            async with Client(server_module.server) as client:
                return await client.call_tool("get_job", {"job_id": 31808164})

        with mock.patch.object(server_module, "_deps", sentinel), mock.patch.object(server_module.tools, "get_job", fake_get_job):
            result = run(call())
        self.assertFalse(result.is_error)
        self.assertEqual(result.structured_content, {"ok": True, "job": {"job_id": 31808164}})

    def test_prompt_mentions_the_job(self):
        async def prompt():
            async with Client(server_module.server) as client:
                return await client.get_prompt("prepare_application", {"job_id": "31808164"})

        text = run(prompt()).messages[0].content.text
        self.assertIn("31808164", text)

    def test_starts_as_a_script_the_way_desktop_mcp_clients_run_it(self):
        params = StdioServerParameters(command=sys.executable, args=[str(REPO / "connector" / "server.py")], cwd=str(Path.home()))

        async def listing():
            async with Client(params) as client:
                return await client.list_tools()

        self.assertEqual({tool.name for tool in run(listing()).tools}, TOOLS)


if __name__ == "__main__":
    unittest.main()
