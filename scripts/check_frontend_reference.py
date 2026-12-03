"""Check the preserved prototype's JavaScript and backend planning-status contract."""

import re
import subprocess
from html.parser import HTMLParser
from pathlib import Path

from ems_backend.app import PlanningPatch

ROOT = Path(__file__).resolve().parents[1]


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inside = False
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.inside = True

    def handle_endtag(self, tag):
        if tag == "script":
            self.inside = False

    def handle_data(self, data):
        if self.inside:
            self.parts.append(data)


def main():
    parser = Scripts()
    parser.feed((ROOT / "docs/frontend/ems-event-planner-prototype.html").read_text())
    source = "\n".join(parser.parts)
    assert source
    subprocess.run(["node", "--check", "--input-type=module"], input=source, text=True, check=True)
    statuses = set(re.findall(r'status: "([^"]+)"', source))
    expected = set(
        PlanningPatch.model_json_schema()["properties"]["planning_status"]["anyOf"][0]["enum"]
    )
    assert statuses == expected
    print(
        "Prototype JavaScript syntax and four planning statuses verified; "
        "no frontend build script exists."
    )


if __name__ == "__main__":
    main()
