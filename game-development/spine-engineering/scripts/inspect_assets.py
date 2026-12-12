#!/usr/bin/env python3
"""Read-only inventory and atlas-reference checks for Spine 4.2/4.3 JSON exports.

Original helper; no Spine runtime code is bundled. Format behavior was checked
against Spine Runtimes SkeletonJson.readAttachment/readSequence,
Sequence.getPath and TextureAtlas (4.2/4.3 source, 2026-12-11):
https://github.com/EsotericSoftware/spine-runtimes/tree/4.3/spine-ts/spine-core/src
Exit codes: 0 checks passed (possibly warnings), 1 inspection failed, 2 CLI misuse.
"""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys


LIMITS = [
    "Supports JSON export inventories for 4.2 and 4.3, not other schema families.",
    "Not a complete schema, bone/link dependency, timeline, or mesh validator.",
    "Attachment counts use declared types (default region); source-linked entries declared mesh remain mesh.",
    "Checks local page-file existence, not image decoding, size, UVs, PMA, or rendering.",
    "Atlas comparison uses the union of supplied region names; runtime loading may differ.",
    "Does not prove bounds, visual correctness, frame rate, performance, or licensing.",
    "Inspection limits: 100000 frames per sequence and 64 suffix digits.",
]
ATTACHMENT_TYPES = {"region", "mesh", "linkedmesh", "boundingbox", "clipping", "path", "point"}
CONSTRAINT_TYPES = ("ik", "transform", "path", "physics", "slider")


class InspectionError(ValueError):
    pass


def fail(message):
    raise InspectionError(message)


def object_value(value, where):
    if not isinstance(value, dict):
        fail(f"{where}: expected an object")
    return value


def string_value(value, where):
    if not isinstance(value, str) or not value:
        fail(f"{where}: expected a nonempty string")
    return value


def integer_value(value, where):
    if type(value) is not int:
        fail(f"{where}: expected an integer")
    return value


def named_items(value, where):
    if not isinstance(value, list):
        fail(f"{where}: expected an array; legacy object-map layouts are unsupported")
    names = []
    for i, item in enumerate(value):
        item = object_value(item, f"{where}[{i}]")
        names.append(string_value(item.get("name"), f"{where}[{i}].name"))
    if len(set(names)) != len(names):
        fail(f"{where}: duplicate names")
    return names


def strict_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            fail(f"JSON contains duplicate object key {key!r}")
        result[key] = value
    return result


def read_export(path, report):
    if path.name.lower().endswith((".spine", ".skel", ".skel.bytes", ".spine.bytes")):
        fail("Binary skeletons and .spine editor projects are unsupported; supply an exported JSON skeleton")
    data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=strict_object,
                      parse_constant=lambda value: fail(f"Non-JSON numeric constant: {value}"))
    root = object_value(data, "export root")
    metadata = object_value(root.get("skeleton"), "skeleton metadata")
    version = string_value(metadata.get("spine"), "skeleton.spine")
    report["spine_version"] = version
    match = re.fullmatch(r"(\d+)\.(\d+)(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?", version)
    if not match:
        fail(f"Unrecognized skeleton.spine version {version!r}")
    family = f"{match[1]}.{match[2]}"
    report["schema_family"] = family
    if family not in ("4.2", "4.3"):
        fail(f"Unsupported schema family {family}; use its matching runtime to inspect it")
    if "-" in version:
        report["warnings"].append("Export has a prerelease suffix; major.minor matching does not prove beta compatibility")
    return root, family


def inventory(root, family, report):
    names = report["inventories"]
    for field in ("bones", "slots", "skins"):
        names[field] = named_items(root.get(field, []), field)
    for field in ("animations", "events"):
        entries = object_value(root.get(field, {}), field)
        for name, value in entries.items():
            string_value(name, f"{field} name")
            object_value(value, f"{field}[{name!r}]")
        names[field] = sorted(entries)
    counts = dict.fromkeys(CONSTRAINT_TYPES, 0)
    if family == "4.3":
        if any(key in root for key in CONSTRAINT_TYPES):
            fail("4.3 export contains legacy root constraint lists; expected the constraints array")
        constraints = root.get("constraints", [])
        named_items(constraints, "constraints")
        for item in constraints:
            kind = string_value(item.get("type"), "constraint.type")
            if kind not in counts:
                fail(f"Unknown 4.3 constraint type {kind!r}")
            counts[kind] += 1
    else:
        if "constraints" in root or "slider" in root:
            fail("4.2 export contains unsupported 4.3-style constraint fields")
        for kind in CONSTRAINT_TYPES[:-1]:
            counts[kind] = len(named_items(root.get(kind, []), kind))
    report["constraint_counts"] = counts
    kinds = Counter()
    regions = set()
    for skin in root.get("skins", []):
        attachments = object_value(skin.get("attachments", {}), f"skin {skin['name']!r} attachments")
        for slot, entries in attachments.items():
            string_value(slot, "attachment slot name")
            entries = object_value(entries, f"attachments[{slot!r}]")
            for placeholder, item in entries.items():
                label = f"{skin['name']}/{slot}/{placeholder}"
                string_value(placeholder, "attachment placeholder")
                item = object_value(item, f"attachment {label}")
                kind = string_value(item.get("type", "region"), f"{label}.type")
                if kind not in ATTACHMENT_TYPES:
                    fail(f"{label}: unsupported attachment type {kind!r}")
                # Count declared types. A mesh can also refer to another mesh.
                kinds[kind] += 1
                if kind not in ("region", "mesh", "linkedmesh"):
                    continue
                name = string_value(item.get("name", placeholder), f"{label}.name")
                path = string_value(item.get("path", name), f"{label}.path")
                sequence = item.get("sequence")
                if sequence is None:
                    regions.add(path)
                    continue
                sequence = object_value(sequence, f"{label}.sequence")
                count = integer_value(sequence.get("count", 0), f"{label}.sequence.count")
                start = integer_value(sequence.get("start", 1), f"{label}.sequence.start")
                digits = integer_value(sequence.get("digits", 0), f"{label}.sequence.digits")
                if count <= 0:
                    fail(f"{label}: sequence count defaults to 0; a usable image sequence needs a positive count")
                if count > 100000 or not 0 <= digits <= 64:
                    fail(f"{label}: sequence exceeds helper inspection limits (100000 frames, 0..64 digits)")
                for i in range(count):
                    suffix = str(start + i)
                    regions.add(path + "0" * max(0, digits - len(suffix)) + suffix)
    report["attachment_type_counts"] = dict(sorted(kinds.items()))
    report["required_regions"] = sorted(regions)


def validate_atlas_fields(fields, kind, where):
    tuples = {"size": 2} if kind == "page" else {
        "xy": 2, "size": 2, "bounds": 4, "offset": 2, "orig": 2, "offsets": 4, "index": 1}
    for key, amount in tuples.items():
        if key not in fields:
            continue
        values = [value.strip() for value in fields[key].split(",")]
        if len(values) != amount or any(not re.fullmatch(r"[+-]?\d+", value) for value in values):
            fail(f"{where}: {key} needs {amount} integer value(s)")
    if "pma" in fields and fields["pma"] not in ("true", "false"):
        fail(f"{where}: pma must be true or false")
    if kind == "region":
        if "bounds" not in fields and not {"xy", "size"}.issubset(fields):
            fail(f"{where}: region needs bounds or legacy xy and size fields")
        rotate = fields.get("rotate", "false")
        if rotate not in ("true", "false") and not re.fullmatch(r"[+-]?\d+", rotate):
            fail(f"{where}: invalid rotate field")


def read_atlas(path, report):
    lines = path.read_text(encoding="utf-8").splitlines()
    i = 0
    pages, regions = [], []

    def fields_at(index):
        fields = {}
        while index < len(lines) and lines[index].strip() and ":" in lines[index]:
            key, value = lines[index].strip().split(":", 1)
            key = key.strip()
            if not key or key in fields:
                fail(f"{path}:{index + 1}: empty or duplicate atlas field")
            fields[key] = value.strip()
            index += 1
        return index, fields

    while i < len(lines) and not lines[i].strip():
        i += 1
    i, _ = fields_at(i)  # Optional atlas header fields, as allowed by TextureAtlas.
    while i < len(lines):
        if not lines[i].strip():
            i += 1
            continue
        page_name = lines[i].strip()
        if ":" in page_name or Path(page_name).is_absolute() or "\\" in page_name:
            fail(f"{path}:{i + 1}: expected a relative local atlas page name with forward slashes")
        page_path = (path.parent / page_name).resolve()
        page = {"name": page_name, "path": str(page_path), "exists": page_path.is_file()}
        pages.append(page)
        if not page["exists"]:
            report["errors"].append(f"Missing atlas page: {page_path}")
        i, fields = fields_at(i + 1)
        validate_atlas_fields(fields, "page", f"{path} page {page_name!r}")
        while i < len(lines) and lines[i].strip():
            region = lines[i]  # Match runtime lookup literally, including accidental spaces.
            if ":" in region:
                fail(f"{path}:{i + 1}: unexpected atlas field where a region name was expected")
            if region != region.strip():
                report["warnings"].append(f"{path}:{i + 1}: region-name outer whitespace is matched literally")
            i, fields = fields_at(i + 1)
            validate_atlas_fields(fields, "region", f"{path} region {region!r}")
            regions.append(region)
    if not pages:
        fail(f"{path}: no atlas pages found")
    if not regions:
        report["warnings"].append(f"{path}: no atlas regions found")
    report["atlases"].append({"path": str(path), "pages": pages, "region_count": len(regions)})
    return regions


def inspect(args):
    path = args.skeleton.resolve()
    report = {"ok": False, "export": str(path), "spine_version": None, "schema_family": None,
              "inventories": {}, "constraint_counts": {}, "attachment_type_counts": {},
              "required_regions": [], "atlases": [], "missing_regions": [],
              "errors": [], "warnings": [], "limits": LIMITS}
    try:
        root, family = read_export(path, report)
        if args.expect_version and family != args.expect_version:
            report["errors"].append(f"Version mismatch: export {family}, expected {args.expect_version}")
        inventory(root, family, report)
        for field, required in (("animations", args.require_animation), ("skins", args.require_skin)):
            for name in required:
                if name not in report["inventories"][field]:
                    report["errors"].append(f"Missing required {field[:-1]}: {name}")
        atlas_regions = []
        for atlas in args.atlas:
            try:
                atlas_regions.extend(read_atlas(atlas.resolve(), report))
            except (OSError, UnicodeError, InspectionError) as error:
                report["errors"].append(str(error))
        if args.atlas:
            report["missing_regions"] = sorted(set(report["required_regions"]) - set(atlas_regions))
            if report["missing_regions"]:
                message = "Missing atlas regions: " + ", ".join(report["missing_regions"])
                report["warnings" if args.allow_missing_regions else "errors"].append(message)
            duplicates = sorted(name for name, count in Counter(atlas_regions).items() if count > 1)
            if duplicates:
                report["warnings"].append("Duplicate atlas region names; lookup may depend on loader/order: " + ", ".join(duplicates))
        else:
            report["warnings"].append("No --atlas supplied: page existence and region coverage were not checked")
        if args.allow_missing_regions:
            report["warnings"].append("--allow-missing-regions is enabled; missing regions are warnings only")
    except (OSError, ValueError, RecursionError) as error:
        report["errors"].append(str(error))
    report["ok"] = not report["errors"]
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("skeleton", type=Path, help="exported Spine JSON skeleton")
    parser.add_argument("--atlas", action="append", type=Path, default=[], help="local .atlas file; repeat to compare the union")
    parser.add_argument("--expect-version", metavar="MAJOR.MINOR", help="require export major.minor family")
    parser.add_argument("--require-animation", action="append", default=[], metavar="NAME")
    parser.add_argument("--require-skin", action="append", default=[], metavar="NAME")
    parser.add_argument("--json", action="store_true", help="print a structured JSON report")
    parser.add_argument("--allow-missing-regions", action="store_true", help="warn instead of failing for missing regions only")
    args = parser.parse_args(argv)
    if args.expect_version and not re.fullmatch(r"\d+\.\d+", args.expect_version):
        parser.error("--expect-version requires MAJOR.MINOR, for example 4.3")
    report = inspect(args)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(f"{'PASS' if report['ok'] else 'FAIL'}: {report['export']}")
        print(f"Spine export: {report['spine_version']}; schema family: {report['schema_family']}")
        for key, names in report["inventories"].items():
            print(f"{key} ({len(names)}): {', '.join(names) or '(none)'}")
        print("Constraint counts:", json.dumps(report["constraint_counts"], sort_keys=True))
        print("Declared attachment types:", json.dumps(report["attachment_type_counts"], sort_keys=True))
        for atlas in report["atlases"]:
            print(f"Atlas: {atlas['path']}; {len(atlas['pages'])} pages, {atlas['region_count']} regions")
        for level in ("errors", "warnings"):
            for message in report[level]:
                print(f"{level[:-1].upper()}: {message}")
        for limit in report["limits"]:
            print(f"LIMIT: {limit}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
