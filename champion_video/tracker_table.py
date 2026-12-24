# SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
# SPDX-License-Identifier: GPL-3.0-only
"""Preview local CSV, pasted cells or a bounded subset of XLSX. Never evaluate formulas."""
from __future__ import annotations

import csv
from io import BytesIO, StringIO
import posixpath
import re
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile


def check_table(rows):
    result, cells, size = [], 0, 0
    for row in rows:
        if not any(row):
            continue
        cells += len(row)
        size += sum(map(len, row))
        if (len(row) > 200 or cells > 250000 or size > 6000000 or len(result) >= 20000
                or any(len(cell) > 4096 for cell in row)):
            raise ValueError("tableSize")
        result.append(row)
    if not result:
        raise ValueError("tableEmpty")
    return result


def csv_rows(raw):
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        text = raw.decode("utf-16")
    else:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeError:
            text = raw.decode("cp1252")
    if "\x00" in text:
        raise ValueError("tableFormat")
    lines = text.lstrip().splitlines()
    if not lines:
        raise ValueError("tableEmpty")
    if re.fullmatch(r"sep=[,;\t]", lines[0], re.I):
        sep = lines[0][-1]
        text = "\n".join(lines[1:])
    else:
        # Prefer explicit tab and semicolon separators over decimal commas.
        # A report title/date may contain punctuation. Score repeated delimiters
        # outside quotes, giving tabs and semicolons priority over decimal commas.
        def rank(sep):
            from collections import Counter
            widths = Counter(len(row) for row in csv.reader(lines[:64], delimiter=sep) if len(row)>1)
            return max(((count, min(width, 20)) for width, count in widths.items()), default=(0,0))
        candidates = [(sep,rank(sep)) for sep in ("\t",";",",")]
        top = max(score[0] for _,score in candidates)
        sep = next((sep for sep,(count,width) in candidates if count and count>=top*.8), ",")
    return check_table(([s.strip() for s in row] for row in csv.reader(StringIO(text, newline=""),
                        delimiter=sep, strict=True)))


def xlsx(raw, index):
    # Read only the selected worksheet and its string table, with no extraction or external requests.
    with ZipFile(BytesIO(raw)) as archive:
        names = archive.namelist()
        if len(names) > 512 or len(names) != len(set(names)):
            raise ValueError("tableSize")
        def xml(name):
            if not name.startswith("xl/") or name not in names:
                raise ValueError("tableFormat")
            if archive.getinfo(name).file_size > 12 * 1024 * 1024:
                raise ValueError("tableSize")
            data = archive.read(name)
            if (b"\0" in data or b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper()
                    or data.count(b"<") > 1400000):
                raise ValueError("tableFormat")
            return ET.fromstring(data.decode("utf-8-sig"))
        rel = {e.get("Id"): posixpath.normpath(posixpath.join("xl", e.get("Target", ""))).lstrip("/")
               for e in xml("xl/_rels/workbook.xml.rels")
               if e.get("TargetMode", "Internal") == "Internal" and e.get("Type", "").endswith("/worksheet")}
        entries = []
        for e in xml("xl/workbook.xml").findall("{*}sheets/{*}sheet"):
            ident = next((v for k,v in e.attrib.items() if k.endswith("}id")), None)
            if e.get("state", "visible") == "visible" and ident in rel:
                entries.append((e.get("name","")[:80],rel[ident]))
        if not 0 <= index < len(entries) <= 100:
            raise ValueError("tableFormat")
        def rich(e):
            return "".join(t.text or "" for t in e.iter() if t.tag.rsplit("}",1)[-1] == "t").strip()
        pool = [rich(e) for e in xml("xl/sharedStrings.xml")] if "xl/sharedStrings.xml" in names else []
        def rows():
            for row in xml(entries[index][1]).findall("{*}sheetData/{*}row"):
                result = []
                for c in row.findall("{*}c"):
                    ref = re.fullmatch(r"([A-Z]{1,3})\d+", c.get("r", ""))
                    if not ref:
                        raise ValueError("tableFormat")
                    col = 0
                    for ch in ref[1]:
                        col = 26 * col + ord(ch)-64
                    if col > 200 or col <= len(result):
                        raise ValueError("tableSize")
                    typ = c.get("t")
                    s = (c.findtext("{*}v") or "").strip()
                    if c.find("{*}f") is not None or typ in ("e","b"):
                        s = "#N/A"
                    elif typ == "s":
                        if not s.isdigit() or int(s) >= len(pool):
                            raise ValueError("tableFormat")
                        s = pool[int(s)]
                    elif typ == "inlineStr":
                        s = rich(c)
                    result.extend([""] * (col-1-len(result)))
                    result.append(s)
                yield result
        try:
            values = check_table(rows())
        except ValueError as error:
            if str(error) != "tableEmpty" or len(entries) == 1:
                raise
            values = []
        return dict(sheets=[name for name,_ in entries], rows=values)


def table(raw, sheet="0"):
    if not 0 < len(raw) <= 8 * 1024 * 1024:
        raise ValueError("tableSize")
    try:
        if raw[:2] == b"PK":
            return xlsx(raw, int(sheet))
        return dict(rows=csv_rows(raw), sheets=[])
    except ValueError as error:
        if str(error) in ("tableEmpty","tableFormat","tableSize"):
            raise
        raise ValueError("tableFormat") from error
    except (BadZipFile, KeyError, ET.ParseError, IndexError, csv.Error, RuntimeError,
            OverflowError, OSError, EOFError, LookupError):
        raise ValueError("tableFormat") from None
