#!/usr/bin/env python3
"""Detect PostgreSQL services that require persistence validation."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path, PurePosixPath


POSTGRES_SERVICES = (
    "analytics",
    "booking",
    "identity",
    "notification",
    "payment",
    "ticketing",
)


def normalize_path(path: str) -> str:
    normalized = PurePosixPath(path.replace("\\", "/")).as_posix()
    while normalized.startswith("./"):
        normalized = normalized[2:]
    if normalized == ".." or normalized.startswith("../"):
        raise ValueError(f"Changed file is outside the repository: {path}")
    return normalized


def changed_files_from_git(repository_root: Path, base: str, head: str) -> list[str]:
    merge_base = subprocess.run(
        ["git", "merge-base", base, head],
        cwd=repository_root,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()
    result = subprocess.run(
        ["git", "diff", "--name-only", "--diff-filter=ACMRTUXB", merge_base, head],
        cwd=repository_root,
        check=True,
        capture_output=True,
        text=True,
    )
    return [line for line in result.stdout.splitlines() if line]


def service_from_path(path: str) -> str | None:
    parts = PurePosixPath(path).parts
    if len(parts) < 2 or parts[0] != "services" or parts[1] not in POSTGRES_SERVICES:
        return None
    return parts[1]


def is_service_persistence_path(path: str, service: str) -> bool:
    prefix = f"services/{service}/"
    relative = path.removeprefix(prefix)
    if relative == path:
        return False
    if relative in {"pom.xml", "src/test/resources/application-test.yml"}:
        return True
    if relative.startswith("src/main/java/"):
        return "/model/entity/" in f"/{relative}" or "/converter/" in f"/{relative}"
    if relative.startswith("src/test/java/") and relative.endswith("MigrationIT.java"):
        return True
    return False


def detect_persistence_services(
    changed_files: list[str], migration_services: list[str]
) -> dict[str, object]:
    unknown_migration_services = sorted(set(migration_services) - set(POSTGRES_SERVICES))
    if unknown_migration_services:
        raise ValueError(
            "Unknown migration validation services: " + ", ".join(unknown_migration_services)
        )

    affected = set(migration_services)
    reasons: dict[str, set[str]] = {
        service: {"migration"} for service in migration_services
    }

    def select(service: str, reason: str) -> None:
        affected.add(service)
        reasons.setdefault(service, set()).add(reason)

    def select_all(reason: str) -> None:
        for service in POSTGRES_SERVICES:
            select(service, reason)

    for raw_path in changed_files:
        path = normalize_path(raw_path)
        if path == "pom.xml" or path.startswith("libs/tickeasy-common/common-jpa/"):
            select_all(path)
            continue
        if path in {
            ".github/scripts/detect-persistence.py",
            ".github/scripts/test_detect_persistence.py",
            ".github/workflows/ci.yml",
        }:
            select_all(path)
            continue
        service = service_from_path(path)
        if service and is_service_persistence_path(path, service):
            select(service, path)

    services = sorted(affected)
    matrix = [
        {
            "service": service,
            "module": f"services/{service}",
            "test": f"{service.title()}MigrationIT",
        }
        for service in services
    ]
    return {
        "affected": bool(services),
        "services": services,
        "matrix": matrix,
        "reasons": {service: sorted(reasons[service]) for service in services},
    }


def github_value(value: object) -> str:
    if isinstance(value, bool):
        return str(value).lower()
    return json.dumps(value, separators=(",", ":"), sort_keys=True)


def write_github_outputs(output_path: Path, result: dict[str, object]) -> None:
    with output_path.open("a", encoding="utf-8") as output_file:
        for name in ("affected", "services", "matrix"):
            output_file.write(f"{name}={github_value(result[name])}\n")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository-root", default=".")
    parser.add_argument("--base", help="Pull Request base revision")
    parser.add_argument("--head", default="HEAD", help="Pull Request head revision")
    parser.add_argument("--changed-file", action="append", default=[])
    parser.add_argument("--migration-services", default="[]", help="JSON service list")
    parser.add_argument("--github-output", default=os.environ.get("GITHUB_OUTPUT"))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repository_root = Path(args.repository_root).resolve()
    try:
        migration_services = json.loads(args.migration_services)
        if not isinstance(migration_services, list) or not all(
            isinstance(service, str) for service in migration_services
        ):
            raise ValueError("--migration-services must be a JSON array of strings")
        if args.changed_file:
            changed_files = args.changed_file
        elif args.base:
            changed_files = changed_files_from_git(repository_root, args.base, args.head)
        else:
            raise ValueError("Provide --base or at least one --changed-file")

        result = detect_persistence_services(changed_files, migration_services)
        print(json.dumps(result, indent=2, sort_keys=True))
        if args.github_output:
            write_github_outputs(Path(args.github_output), result)
        return 0
    except (json.JSONDecodeError, OSError, subprocess.CalledProcessError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
