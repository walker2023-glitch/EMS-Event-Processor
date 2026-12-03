"""Compare staged exports for retry without overwriting private objects."""

import io
import zipfile
from xml.etree import ElementTree


def equivalent_export(existing: bytes, generated: bytes) -> bool:
    """Ignore ZIP timestamps and only core created/modified times; retain all other bytes.

    The existing exporter includes generation timestamps. A retry can reuse its
    previous output only when every other entry (including cells/styles) matches.
    This never rewrites either workbook and is never used for source files.
    """
    try:
        with (
            zipfile.ZipFile(io.BytesIO(existing)) as left,
            zipfile.ZipFile(io.BytesIO(generated)) as right,
        ):
            if sorted(left.namelist()) != sorted(right.namelist()):
                return False
            for name in left.namelist():
                a, b = left.read(name), right.read(name)
                if name == "docProps/core.xml":
                    normalized = []
                    for content in (a, b):
                        root = ElementTree.fromstring(content)
                        for element in list(root):
                            if element.tag in {
                                "{http://purl.org/dc/terms/}created",
                                "{http://purl.org/dc/terms/}modified",
                            }:
                                root.remove(element)
                        normalized.append(ElementTree.tostring(root))
                    a, b = normalized
                if a != b:
                    return False
            return True
    except (zipfile.BadZipFile, ElementTree.ParseError, ValueError):
        return False
