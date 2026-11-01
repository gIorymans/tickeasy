#!/usr/bin/env python3
"""Validate PostgreSQL migration commits and versions in a Git range."""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path, PurePosixPath


POSTGRES_SERVICES = frozenset(
    {"identity", "booking", "payment", "ticketing", "analytics", "notification"}
)
MIGRATION_PATH_PATTERN = re.compile(
    r"^services/([^/]+)/src/main/resources/db/migration/(.+)$"
)
MIGRATION_FILENAME_PATTERN = re.compile(r"^V([0-9]{3})__[a-z0-9_]+\.sql$")
DB_CHANGE_PATTERN = re.compile(r"\[db-change:([a-z]+)\]$")
DB_CHANGE_MARKER_PATTERN = re.compile(r"\[db-change", re.IGNORECASE)
DB_CHANGE_TOKEN_PATTERN = re.compile(r"\[db-change:[^\]]*\]", re.IGNORECASE)


@dataclass(frozen=True)
class FileChange:
    status: str
    old_path: str | None
    new_path: str | None

    @property
    def paths(self) -> tuple[str, ...]:
        return tuple(path for path in (self.old_path, self.new_path) if path)


@dataclass(frozen=True, order=True)
class PolicyError:
    commit: str
    service: str
    path: str
    reason: str

    def render(self) -> str:
        return (
            f"ERROR service={self.service} commit={self.commit} "
            f"file={self.path} reason={self.reason}"
        )


@dataclass(frozen=True)
class CheckResult:
    errors: tuple[PolicyError, ...]
    migration_services: tuple[str, ...]
    validation_services: tuple[str, ...]


def normalize_path(path: str) -> str:
    normalized = PurePosixPath(path.replace("\\", "/")).as_posix()
    while normalized.startswith("./"):
        normalized = normalized[2:]
    return normalized


def migration_parts(path: str) -> tuple[str, str] | None:
    match = MIGRATION_PATH_PATTERN.fullmatch(normalize_path(path))
    if not match:
        return None
    if match.group(2) == ".gitkeep" or match.group(1) not in POSTGRES_SERVICES:
        return None
    return match.group(1), match.group(2)


def migration_version(filename: str) -> int | None:
    match = MIGRATION_FILENAME_PATTERN.fullmatch(filename)
    return int(match.group(1)) if match else None


def parse_db_change_service(subject: str) -> tuple[str | None, str | None]:
    marker_present = bool(DB_CHANGE_MARKER_PATTERN.search(subject))
    tokens = DB_CHANGE_TOKEN_PATTERN.findall(subject)
    match = DB_CHANGE_PATTERN.search(subject)

    if not marker_present:
        return None, None
    if len(tokens) != 1 or not match:
        return None, "db-change flag must appear exactly once at the end of the subject"

    service = match.group(1)
    if service not in POSTGRES_SERVICES:
        return None, f"unsupported db-change service '{service}'"
    return service, None


def parse_entity_impact(trailers: list[tuple[str, str]]) -> tuple[str, str | None]:
    matching = [(key, value) for key, value in trailers if key.lower() == "entity-impact"]
    if not matching:
        return "required", None
    if len(matching) != 1:
        return "required", "Entity-Impact trailer must not appear more than once"

    key, value = matching[0]
    if key != "Entity-Impact":
        return "required", "Entity-Impact trailer name is case-sensitive"
    if value not in {"none", "required"}:
        return "required", "Entity-Impact must be 'none' or 'required'"
    return value, None


def run_git(
    repository_root: Path, arguments: list[str], input_text: str | None = None
) -> str:
    result = subprocess.run(
        ["git", *arguments],
        cwd=repository_root,
        check=True,
        capture_output=True,
        text=True,
        input=input_text,
    )
    return result.stdout


def commit_trailers(repository_root: Path, commit: str) -> list[tuple[str, str]]:
    message = run_git(repository_root, ["show", "-s", "--format=%B", commit])
    parsed = run_git(repository_root, ["interpret-trailers", "--parse"], message)
    trailers: list[tuple[str, str]] = []
    for line in parsed.splitlines():
        key, separator, value = line.partition(":")
        if separator:
            trailers.append((key.strip(), value.strip()))
    return trailers


def commit_changes(repository_root: Path, commit: str) -> list[FileChange]:
    output = run_git(
        repository_root,
        [
            "diff-tree",
            "--root",
            "--no-commit-id",
            "--name-status",
            "-r",
            "-M",
            "-C",
            commit,
        ],
    )
    changes: list[FileChange] = []
    for line in output.splitlines():
        columns = line.split("\t")
        status = columns[0]
        kind = status[0]
        if kind in {"R", "C"} and len(columns) == 3:
            changes.append(FileChange(kind, normalize_path(columns[1]), normalize_path(columns[2])))
        elif len(columns) == 2:
            path = normalize_path(columns[1])
            changes.append(
                FileChange(kind, path if kind == "D" else None, None if kind == "D" else path)
            )
        else:
            raise ValueError(f"Unable to parse Git name-status line: {line}")
    return changes


def migration_tree(repository_root: Path, revision: str) -> dict[str, str]:
    output = run_git(repository_root, ["ls-tree", "-r", revision])
    result: dict[str, str] = {}
    for line in output.splitlines():
        metadata, separator, raw_path = line.partition("\t")
        if not separator:
            continue
        path = normalize_path(raw_path)
        parts = migration_parts(path)
        if not parts or parts[0] not in POSTGRES_SERVICES:
            continue
        fields = metadata.split()
        if len(fields) >= 3:
            result[path] = fields[2]
    return result


def add_error(
    errors: set[PolicyError],
    commit: str,
    service: str | None,
    path: str | None,
    reason: str,
) -> None:
    errors.add(
        PolicyError(
            commit=commit[:8] if commit not in {"range", "-"} else commit,
            service=service or "unknown",
            path=path or "-",
            reason=reason,
        )
    )


def validate_commit(
    repository_root: Path,
    commit: str,
    errors: set[PolicyError],
    migration_services: set[str],
    validation_services: set[str],
    allow_merge_commits: bool = False,
) -> None:
    subject = run_git(repository_root, ["show", "-s", "--format=%s", commit]).strip()
    parents = run_git(repository_root, ["show", "-s", "--format=%P", commit]).split()
    if len(parents) > 1:
        if allow_merge_commits:
            if len(parents) != 2:
                add_error(
                    errors,
                    commit,
                    None,
                    None,
                    "only two-parent merge commits are supported on main",
                )
                return
            merge_changes = run_git(
                repository_root,
                ["diff", "--name-only", parents[1], commit],
            ).splitlines()
            for path in merge_changes:
                parts = migration_parts(path)
                if parts:
                    add_error(
                        errors,
                        commit,
                        parts[0],
                        path,
                        "merge commit must not alter migrations from the merged branch",
                    )
            return
        add_error(
            errors,
            commit,
            None,
            None,
            "merge commits are not supported; rebase the branch onto main",
        )
        return

    changes = commit_changes(repository_root, commit)
    migration_changes = [
        change for change in changes if any(migration_parts(path) for path in change.paths)
    ]
    other_changes = [change for change in changes if change not in migration_changes]
    declared_service, flag_error = parse_db_change_service(subject)

    if flag_error:
        add_error(errors, commit, None, None, flag_error)

    if declared_service is None:
        for change in migration_changes:
            path = next(path for path in change.paths if migration_parts(path))
            service, _ = migration_parts(path) or (None, None)
            add_error(
                errors,
                commit,
                service,
                path,
                "migration file is not allowed in a commit without a valid db-change flag",
            )
        return

    migration_services.add(declared_service)
    if not migration_changes:
        add_error(
            errors,
            commit,
            declared_service,
            None,
            "db-change commit must add at least one migration file",
        )
    for change in other_changes:
        add_error(
            errors,
            commit,
            declared_service,
            change.new_path or change.old_path,
            "db-change commit may contain migration SQL files only",
        )

    for change in migration_changes:
        migration_paths = [path for path in change.paths if migration_parts(path)]
        for path in migration_paths:
            service, filename = migration_parts(path) or (None, None)
            if service not in POSTGRES_SERVICES:
                add_error(errors, commit, service, path, "migration belongs to an unsupported service")
            elif service != declared_service:
                add_error(
                    errors,
                    commit,
                    service,
                    path,
                    f"migration path does not match declared service '{declared_service}'",
                )
            if filename and migration_version(filename) is None:
                add_error(
                    errors,
                    commit,
                    service,
                    path,
                    "filename must match VNNN__lower_snake_case.sql",
                )
        if change.status != "A":
            path = change.new_path or change.old_path
            service = migration_parts(path)[0] if path and migration_parts(path) else declared_service
            add_error(
                errors,
                commit,
                service,
                path,
                f"migration files must be added, not status '{change.status}'",
            )

    impact, trailer_error = parse_entity_impact(commit_trailers(repository_root, commit))
    if trailer_error:
        add_error(errors, commit, declared_service, None, trailer_error)
    if impact != "none" or trailer_error:
        validation_services.add(declared_service)

def validate_migration_tree(
    base_tree: dict[str, str],
    head_tree: dict[str, str],
    head: str,
    errors: set[PolicyError],
) -> None:
    for path, base_object in sorted(base_tree.items()):
        parts = migration_parts(path)
        service = parts[0] if parts else None
        if path not in head_tree:
            add_error(errors, head, service, path, "migration present at merge base was removed or renamed")
        elif head_tree[path] != base_object:
            add_error(errors, head, service, path, "migration present at merge base was modified")

    by_service: dict[str, list[tuple[int, str]]] = {
        service: [] for service in POSTGRES_SERVICES
    }
    for path in sorted(head_tree):
        service, filename = migration_parts(path) or (None, None)
        if service not in POSTGRES_SERVICES:
            add_error(errors, head, service, path, "migration belongs to an unsupported service")
            continue
        version = migration_version(filename or "")
        if version is None:
            add_error(errors, head, service, path, "filename must match VNNN__lower_snake_case.sql")
            continue
        by_service[service].append((version, path))

    for service, entries in by_service.items():
        paths_by_version: dict[int, list[str]] = {}
        for version, path in entries:
            paths_by_version.setdefault(version, []).append(path)
        for version, paths in paths_by_version.items():
            if len(paths) > 1:
                add_error(
                    errors,
                    head,
                    service,
                    ",".join(paths),
                    f"duplicate migration version V{version:03d}",
                )

        versions = sorted(paths_by_version)
        if versions:
            expected = list(range(1, versions[-1] + 1))
            if versions != expected:
                missing = sorted(set(expected) - set(versions))
                add_error(
                    errors,
                    head,
                    service,
                    None,
                    "migration versions must start at V001 and be continuous; missing "
                    + ", ".join(f"V{version:03d}" for version in missing),
                )

    new_paths = set(head_tree) - set(base_tree)
    for service in POSTGRES_SERVICES:
        new_versions = sorted(
            version
            for path in new_paths
            for path_service, filename in [migration_parts(path) or (None, None)]
            for version in [migration_version(filename or "")]
            if path_service == service and version is not None
        )
        if not new_versions:
            continue
        base_versions = [
            version
            for path in base_tree
            for path_service, filename in [migration_parts(path) or (None, None)]
            for version in [migration_version(filename or "")]
            if path_service == service and version is not None
        ]
        expected_first = max(base_versions, default=0) + 1
        expected_new = list(range(expected_first, expected_first + len(new_versions)))
        if new_versions != expected_new:
            add_error(
                errors,
                head,
                service,
                None,
                "new migrations must begin at "
                f"V{expected_first:03d} and be continuous; found "
                + ", ".join(f"V{version:03d}" for version in new_versions),
            )


def check_repository(
    repository_root: Path,
    base: str,
    head: str,
    allow_merge_commits: bool = False,
) -> CheckResult:
    merge_base = run_git(repository_root, ["merge-base", base, head]).strip()
    commits = [
        line
        for line in run_git(
            repository_root,
            ["rev-list", "--reverse", "--topo-order", f"{merge_base}..{head}"],
        ).splitlines()
        if line
    ]

    base_tree = migration_tree(repository_root, merge_base)
    head_tree = migration_tree(repository_root, head)

    errors: set[PolicyError] = set()
    migration_services: set[str] = set()
    validation_services: set[str] = set()
    for commit in commits:
        validate_commit(
            repository_root,
            commit,
            errors,
            migration_services,
            validation_services,
            allow_merge_commits,
        )

    validate_migration_tree(
        base_tree,
        head_tree,
        head,
        errors,
    )
    migration_services.update(
        service
        for path in set(head_tree) - set(base_tree)
        for service, _ in [migration_parts(path) or (None, None)]
        if service in POSTGRES_SERVICES
    )
    return CheckResult(
        errors=tuple(sorted(errors)),
        migration_services=tuple(sorted(migration_services)),
        validation_services=tuple(sorted(validation_services)),
    )


def write_github_outputs(output_path: Path, result: CheckResult) -> None:
    with output_path.open("a", encoding="utf-8") as output_file:
        output_file.write(
            "migration_services=["
            + ",".join(f'\"{service}\"' for service in result.migration_services)
            + "]\n"
        )
        output_file.write(
            "validation_services=["
            + ",".join(f'\"{service}\"' for service in result.validation_services)
            + "]\n"
        )
        output_file.write(
            f"has_migrations={'true' if result.migration_services else 'false'}\n"
        )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository-root", default=".")
    parser.add_argument("--base", required=True, help="Base revision")
    parser.add_argument("--head", required=True, help="Head revision")
    parser.add_argument(
        "--allow-merge-commits",
        action="store_true",
        help="Allow merge commits that form the boundary of a protected main-branch push",
    )
    parser.add_argument(
        "--github-output",
        default=os.environ.get("GITHUB_OUTPUT"),
        help="Optional GitHub Actions output file",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        result = check_repository(
            Path(args.repository_root).resolve(),
            args.base,
            args.head,
            allow_merge_commits=args.allow_merge_commits,
        )
        for error in result.errors:
            print(error.render(), file=sys.stderr)
            if error.path != "-":
                print(
                    f"::error file={error.path},title=Migration policy::{error.reason}",
                    file=sys.stderr,
                )
        if args.github_output:
            write_github_outputs(Path(args.github_output), result)
        print("Migration services: " + (", ".join(result.migration_services) or "none"))
        print("Persistence validation services: " + (", ".join(result.validation_services) or "none"))
        if result.errors:
            print(f"Migration policy failed with {len(result.errors)} error(s).", file=sys.stderr)
            return 1
        print("Migration policy passed.")
        return 0
    except (OSError, subprocess.CalledProcessError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
