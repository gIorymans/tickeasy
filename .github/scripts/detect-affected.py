#!/usr/bin/env python3
"""Detect application components affected by a set of changed files.

Maven relationships are read from the POM files at the checked-out revision, so
adding or removing a common-library dependency does not require a handwritten CI
dependency matrix.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path, PurePosixPath


MAVEN_NAMESPACE = {"m": "http://maven.apache.org/POM/4.0.0"}


@dataclass(frozen=True)
class MavenModule:
    artifact: str
    path: str
    dependencies: frozenset[str]


def parse_pom(pom_path: Path, repository_root: Path) -> MavenModule:
    root = ET.parse(pom_path).getroot()
    artifact = root.findtext("m:artifactId", namespaces=MAVEN_NAMESPACE)
    if not artifact:
        raise ValueError(f"Missing artifactId in {pom_path}")

    dependencies = frozenset(
        dependency.text.strip()
        for dependency in root.findall(
            "m:dependencies/m:dependency/m:artifactId", MAVEN_NAMESPACE
        )
        if dependency.text and dependency.text.strip()
    )
    return MavenModule(
        artifact=artifact,
        path=pom_path.parent.relative_to(repository_root).as_posix(),
        dependencies=dependencies,
    )


def discover_modules(repository_root: Path) -> tuple[dict[str, MavenModule], dict[str, MavenModule]]:
    common_module_list = [
        module
        for pom in sorted((repository_root / "libs/tickeasy-common").glob("*/pom.xml"))
        for module in [parse_pom(pom, repository_root)]
    ]
    common_artifacts = [module.artifact for module in common_module_list]
    duplicate_common_artifacts = sorted(
        artifact
        for artifact in set(common_artifacts)
        if common_artifacts.count(artifact) > 1
    )
    if duplicate_common_artifacts:
        raise ValueError(
            "Duplicate common Maven artifactIds: "
            + ", ".join(duplicate_common_artifacts)
        )
    common_modules = {module.artifact: module for module in common_module_list}
    service_modules = {
        module.path.removeprefix("services/"): module
        for pom in sorted((repository_root / "services").glob("*/pom.xml"))
        for module in [parse_pom(pom, repository_root)]
    }
    return common_modules, service_modules


def pom_modules(pom_path: Path) -> set[str]:
    root = ET.parse(pom_path).getroot()
    return {
        element.text.strip()
        for element in root.findall("m:modules/m:module", MAVEN_NAMESPACE)
        if element.text and element.text.strip()
    }


def validate_graph(
    repository_root: Path,
    common_modules: dict[str, MavenModule],
    service_modules: dict[str, MavenModule],
) -> None:
    errors: list[str] = []

    all_modules = [*common_modules.values(), *service_modules.values()]
    artifacts = [module.artifact for module in all_modules]
    duplicate_artifacts = sorted(
        artifact for artifact in set(artifacts) if artifacts.count(artifact) > 1
    )
    if duplicate_artifacts:
        errors.append(f"Duplicate Maven artifactIds: {', '.join(duplicate_artifacts)}")

    root_modules = pom_modules(repository_root / "pom.xml")
    if "libs/tickeasy-common" not in root_modules:
        errors.append("libs/tickeasy-common is missing from root pom.xml <modules>")
    missing_services = sorted(
        module.path for module in service_modules.values() if module.path not in root_modules
    )
    if missing_services:
        errors.append(
            "Services missing from root pom.xml <modules>: " + ", ".join(missing_services)
        )

    common_parent_modules = pom_modules(repository_root / "libs/tickeasy-common/pom.xml")
    expected_common_paths = {
        module.path.removeprefix("libs/tickeasy-common/")
        for module in common_modules.values()
    }
    missing_common = sorted(expected_common_paths - common_parent_modules)
    stale_common = sorted(common_parent_modules - expected_common_paths)
    if missing_common:
        errors.append(
            "Common modules missing from libs/tickeasy-common/pom.xml: "
            + ", ".join(missing_common)
        )
    if stale_common:
        errors.append(
            "Unknown common modules in libs/tickeasy-common/pom.xml: "
            + ", ".join(stale_common)
        )

    unresolved_common_dependencies = sorted(
        {
            dependency
            for module in all_modules
            for dependency in module.dependencies
            if dependency.startswith("common-") and dependency not in common_modules
        }
    )
    if unresolved_common_dependencies:
        errors.append(
            "Unresolved internal common dependencies: "
            + ", ".join(unresolved_common_dependencies)
        )

    common_directories_without_pom = sorted(
        path.name
        for path in (repository_root / "libs/tickeasy-common").iterdir()
        if path.is_dir() and path.name != "target" and not (path / "pom.xml").is_file()
    )
    if common_directories_without_pom:
        errors.append(
            "Common module directories missing pom.xml: "
            + ", ".join(common_directories_without_pom)
        )

    if errors:
        raise ValueError("Invalid Maven module graph:\n- " + "\n- ".join(errors))


def transitive_dependencies(
    artifact: str,
    modules_by_artifact: dict[str, MavenModule],
    visiting: set[str] | None = None,
) -> set[str]:
    visiting = set() if visiting is None else visiting
    if artifact in visiting:
        raise ValueError(f"Cyclic internal Maven dependency involving {artifact}")

    module = modules_by_artifact[artifact]
    internal_dependencies = module.dependencies & modules_by_artifact.keys()
    result = set(internal_dependencies)
    for dependency in internal_dependencies:
        result.update(
            transitive_dependencies(
                dependency, modules_by_artifact, visiting | {artifact}
            )
        )
    return result


def changed_files_from_git(repository_root: Path, base: str, head: str) -> list[str]:
    if base and set(base) == {"0"}:
        command = ["git", "ls-tree", "-r", "--name-only", head]
    else:
        command = ["git", "diff", "--name-only", "--diff-filter=ACMRTUXB", base, head]
    result = subprocess.run(
        command,
        cwd=repository_root,
        check=True,
        capture_output=True,
        text=True,
    )
    return [line.strip() for line in result.stdout.splitlines() if line.strip()]


def normalize_changed_file(path: str) -> str:
    normalized = PurePosixPath(path.replace("\\", "/")).as_posix()
    while normalized.startswith("./"):
        normalized = normalized[2:]
    if normalized == ".." or normalized.startswith("../"):
        raise ValueError(f"Changed file is outside the repository: {path}")
    return normalized


def detect_affected(
    changed_files: list[str],
    common_modules: dict[str, MavenModule],
    service_modules: dict[str, MavenModule],
    force_all: bool,
) -> dict[str, object]:
    all_services = set(service_modules)
    affected_services: set[str] = set()
    changed_common_artifacts: set[str] = set()
    frontend = force_all
    infrastructure = force_all
    warnings: list[str] = []

    common_by_directory = {
        module.path.removeprefix("libs/tickeasy-common/"): artifact
        for artifact, module in common_modules.items()
    }

    def select_all_backend() -> None:
        affected_services.update(all_services)
        changed_common_artifacts.update(common_modules)

    if force_all:
        select_all_backend()

    for raw_path in changed_files:
        path = normalize_changed_file(raw_path)
        parts = PurePosixPath(path).parts

        if path == "pom.xml" or path == "checkstyle.xml" or path.startswith(".mvn/"):
            select_all_backend()
        elif path in {".dockerignore", "docker-compose.dev.yml"}:
            select_all_backend()
            frontend = True
            infrastructure = True
        elif path.startswith("services/"):
            service = parts[1] if len(parts) > 1 else ""
            if service in service_modules:
                affected_services.add(service)
            else:
                warnings.append(
                    f"Unknown service path '{path}'; selecting all backend services"
                )
                select_all_backend()
        elif path == "libs/tickeasy-common/pom.xml":
            select_all_backend()
        elif path.startswith("libs/tickeasy-common/"):
            common_directory = parts[2] if len(parts) > 2 else ""
            artifact = common_by_directory.get(common_directory)
            if artifact:
                changed_common_artifacts.add(artifact)
            else:
                warnings.append(
                    f"Unknown common module path '{path}'; selecting all backend services"
                )
                select_all_backend()
        elif path.startswith("libs/tickeasy-contracts/"):
            # Contracts do not expose machine-readable consumers yet.
            select_all_backend()
            frontend = True
        elif path.startswith("apps/web/") or path.startswith("docs/08-uidesign/"):
            frontend = True
        elif path.startswith("infra/") or path == "Taskfile.yml":
            infrastructure = True
        elif path.startswith(".github/workflows/") or path.startswith(".github/scripts/"):
            # Pipeline changes must exercise every application build path.
            select_all_backend()
            frontend = True

    modules_by_artifact = {
        module.artifact: module
        for module in [*common_modules.values(), *service_modules.values()]
    }
    for service, module in service_modules.items():
        service_dependencies = transitive_dependencies(module.artifact, modules_by_artifact)
        if service_dependencies & changed_common_artifacts:
            affected_services.add(service)

    backend_entries = [
        {
            "service": service,
            "module": service_modules[service].path,
            "artifact": service_modules[service].artifact,
            "image": service_modules[service].artifact,
            "dockerfile": f"services/{service}/Dockerfile",
            "context": ".",
        }
        for service in sorted(affected_services)
    ]
    affected_maven_modules = sorted(
        {entry["module"] for entry in backend_entries}
        | {
            common_modules[artifact].path
            for artifact in changed_common_artifacts
        }
    )
    backend_modules = ",".join(affected_maven_modules)
    return {
        "backend": backend_entries,
        "backend_services": [entry["service"] for entry in backend_entries],
        "backend_modules": backend_modules,
        "changed_common_modules": sorted(changed_common_artifacts),
        "backend_changed": bool(affected_maven_modules),
        "frontend": frontend,
        "infrastructure": infrastructure,
        "any_changed": bool(affected_maven_modules) or frontend or infrastructure,
        "changed_files": sorted(normalize_changed_file(path) for path in changed_files),
        "warnings": warnings,
    }


def github_value(value: object) -> str:
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, str):
        return value
    return json.dumps(value, separators=(",", ":"), sort_keys=True)


def write_github_outputs(output_path: Path, result: dict[str, object]) -> None:
    output_names = (
        "backend",
        "backend_services",
        "backend_modules",
        "backend_changed",
        "frontend",
        "infrastructure",
        "any_changed",
    )
    with output_path.open("a", encoding="utf-8") as output_file:
        for name in output_names:
            output_file.write(f"{name}={github_value(result[name])}\n")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository-root", default=".")
    parser.add_argument("--base", help="Base Git revision")
    parser.add_argument("--head", default="HEAD", help="Head Git revision")
    parser.add_argument(
        "--changed-file",
        action="append",
        default=[],
        help="Changed path; repeat for multiple files instead of using --base",
    )
    parser.add_argument("--all", action="store_true", help="Select every component")
    parser.add_argument(
        "--self-check",
        action="store_true",
        help="Validate module discovery and exit without detecting changes",
    )
    parser.add_argument(
        "--github-output",
        default=os.environ.get("GITHUB_OUTPUT"),
        help="Write GitHub Actions outputs to this file",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repository_root = Path(args.repository_root).resolve()
    try:
        common_modules, service_modules = discover_modules(repository_root)
        validate_graph(repository_root, common_modules, service_modules)
        if args.self_check:
            print(
                f"Dependency graph is valid: {len(common_modules)} common modules, "
                f"{len(service_modules)} services"
            )
            return 0

        if args.all:
            changed_files = args.changed_file
        elif args.changed_file:
            changed_files = args.changed_file
        elif args.base:
            changed_files = changed_files_from_git(
                repository_root, args.base, args.head
            )
        else:
            raise ValueError("Provide --base, at least one --changed-file, or --all")

        result = detect_affected(
            changed_files, common_modules, service_modules, args.all
        )
        print(json.dumps(result, indent=2, sort_keys=True))
        for warning in result["warnings"]:
            print(f"warning: {warning}", file=sys.stderr)
        if args.github_output:
            write_github_outputs(Path(args.github_output), result)
        return 0
    except (ET.ParseError, OSError, subprocess.CalledProcessError, ValueError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
