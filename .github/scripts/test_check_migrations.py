import importlib.util
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT_PATH = Path(__file__).with_name("check-migrations.py")
SPEC = importlib.util.spec_from_file_location("check_migrations", SCRIPT_PATH)
assert SPEC and SPEC.loader
CHECKER = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = CHECKER
SPEC.loader.exec_module(CHECKER)


class ParsingTest(unittest.TestCase):
    def test_missing_entity_impact_defaults_to_required(self):
        self.assertEqual(CHECKER.parse_entity_impact([]), ("required", None))

    def test_none_is_an_explicit_opt_out(self):
        self.assertEqual(
            CHECKER.parse_entity_impact([("Entity-Impact", "none")]),
            ("none", None),
        )

    def test_invalid_or_duplicate_entity_impact_fails(self):
        _, invalid_error = CHECKER.parse_entity_impact(
            [("Entity-Impact", "sometimes")]
        )
        _, duplicate_error = CHECKER.parse_entity_impact(
            [("Entity-Impact", "none"), ("Entity-Impact", "required")]
        )
        self.assertIsNotNone(invalid_error)
        self.assertIsNotNone(duplicate_error)

    def test_flag_must_be_unique_and_at_end(self):
        self.assertEqual(
            CHECKER.parse_db_change_service(
                "feat(identity): add schema [db-change:identity]"
            ),
            ("identity", None),
        )
        _, misplaced_error = CHECKER.parse_db_change_service(
            "feat(identity): [db-change:identity] add schema"
        )
        _, duplicate_error = CHECKER.parse_db_change_service(
            "feat(identity): [db-change:identity] add schema [db-change:identity]"
        )
        self.assertIsNotNone(misplaced_error)
        self.assertIsNotNone(duplicate_error)


class MigrationPolicyIntegrationTest(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.repository = Path(self.temporary_directory.name)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Migration Policy Test")
        self.git("config", "user.email", "migration-policy@example.test")
        self.write("README.md", "test repository\n")
        self.commit("chore: initialize repository")
        self.base = self.revision()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def git(self, *arguments):
        return subprocess.run(
            ["git", *arguments],
            cwd=self.repository,
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()

    def write(self, relative_path, content):
        path = self.repository / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")

    def commit(self, subject, body=None):
        self.git("add", "--all")
        arguments = ["commit", "-m", subject]
        if body:
            arguments.extend(["-m", body])
        self.git(*arguments)
        return self.revision()

    def revision(self):
        return self.git("rev-parse", "HEAD")

    def check(self):
        return CHECKER.check_repository(self.repository, self.base, self.revision())

    def check_push(self):
        return CHECKER.check_repository(
            self.repository,
            self.base,
            self.revision(),
            allow_merge_commits=True,
        )

    def migration_path(self, filename, service="identity"):
        return f"services/{service}/src/main/resources/db/migration/{filename}"

    def reasons(self, result):
        return [error.reason for error in result.errors]

    def test_regular_commit_without_migration_passes(self):
        self.write("services/identity/src/main/java/User.java", "class User {}\n")
        self.commit("feat(identity): add user")

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ())
        self.assertEqual(result.validation_services, ())

    def test_gitkeep_in_migration_directory_is_not_a_migration(self):
        self.write(self.migration_path(".gitkeep"), "")
        self.commit("chore(identity): initialize migration directory")

        result = self.check()

        self.assertEqual(result.errors, ())

    def test_existing_non_postgres_migration_tree_is_ignored(self):
        self.write(
            "services/catalog/src/main/resources/db/migration/V001__defaults.json",
            "{}\n",
        )
        self.commit("chore(catalog): add MongoDB defaults")
        self.base = self.revision()

        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ("identity",))
        self.assertEqual(result.validation_services, ("identity",))

    def test_new_non_postgres_migration_in_regular_commit_passes(self):
        self.write(
            "services/catalog/src/main/resources/db/migration/V002__add_indexes.js",
            "db.events.createIndex({ slug: 1 });\n",
        )
        self.commit("feat(catalog): add event indexes")

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ())

    def test_migration_without_trailer_defaults_to_validation(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ("identity",))
        self.assertEqual(result.validation_services, ("identity",))

    def test_none_trailer_opts_out_of_validation(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit(
            "perf(identity): add users index [db-change:identity]",
            "Entity-Impact: none",
        )

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ("identity",))
        self.assertEqual(result.validation_services, ())

    def test_migration_in_regular_commit_fails(self):
        path = self.migration_path("V001__create_users.sql")
        self.write(path, "create table users ();\n")
        self.commit("feat(identity): create users schema")

        result = self.check()

        self.assertTrue(
            any("without a valid db-change flag" in reason for reason in self.reasons(result))
        )

    def test_db_change_commit_with_source_file_fails(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.write("services/identity/src/main/java/User.java", "class User {}\n")
        self.commit("feat(identity): create users schema [db-change:identity]")

        result = self.check()

        self.assertIn(
            "db-change commit may contain migration SQL files only",
            self.reasons(result),
        )

    def test_declared_service_must_match_path(self):
        self.write(
            self.migration_path("V001__create_bookings.sql", "booking"),
            "create table bookings ();\n",
        )
        self.commit("feat(identity): create booking schema [db-change:identity]")

        result = self.check()

        self.assertTrue(
            any("does not match declared service" in reason for reason in self.reasons(result))
        )

    def test_versions_must_start_at_one_and_be_continuous(self):
        self.write(self.migration_path("V002__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")

        result = self.check()

        self.assertTrue(any("missing V001" in reason for reason in self.reasons(result)))
        self.assertTrue(any("begin at V001" in reason for reason in self.reasons(result)))

    def test_duplicate_version_fails(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.write(self.migration_path("V001__create_roles.sql"), "create table roles ();\n")
        self.commit("feat(identity): create identity schema [db-change:identity]")

        result = self.check()

        self.assertTrue(any("duplicate migration version V001" in reason for reason in self.reasons(result)))

    def test_two_services_may_use_the_same_version(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")
        self.write(
            self.migration_path("V001__create_bookings.sql", "booking"),
            "create table bookings ();\n",
        )
        self.commit("feat(booking): create bookings schema [db-change:booking]")

        result = self.check()

        self.assertEqual(result.errors, ())
        self.assertEqual(result.migration_services, ("booking", "identity"))

    def test_modifying_migration_from_base_fails(self):
        path = self.migration_path("V001__create_users.sql")
        self.write(path, "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")
        self.base = self.revision()

        self.write(path, "create table users (id bigint);\n")
        self.commit("fix(identity): change users schema [db-change:identity]")
        result = self.check()

        self.assertTrue(any("must be added" in reason for reason in self.reasons(result)))
        self.assertTrue(any("merge base was modified" in reason for reason in self.reasons(result)))

    def test_invalid_entity_impact_fails_and_keeps_safe_default(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit(
            "feat(identity): create users schema [db-change:identity]",
            "Entity-Impact: maybe",
        )

        result = self.check()

        self.assertIn("Entity-Impact must be 'none' or 'required'", self.reasons(result))
        self.assertEqual(result.validation_services, ("identity",))

    def test_main_push_allows_merge_boundary_and_detects_actual_migration(self):
        self.git("checkout", "-b", "feat/identity-schema")
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")
        self.git("checkout", "main")
        self.git("merge", "--no-ff", "feat/identity-schema", "-m", "merge identity schema")

        pull_request_result = self.check()
        push_result = self.check_push()

        self.assertTrue(
            any(
                "merge commits are not supported" in reason
                for reason in self.reasons(pull_request_result)
            )
        )
        self.assertEqual(push_result.errors, ())
        self.assertEqual(push_result.migration_services, ("identity",))

    def test_github_outputs_include_has_migrations(self):
        self.write(self.migration_path("V001__create_users.sql"), "create table users ();\n")
        self.commit("feat(identity): create users schema [db-change:identity]")
        result = self.check()

        output_path = self.repository / "github-output.txt"
        CHECKER.write_github_outputs(output_path, result)
        output = output_path.read_text(encoding="utf-8")

        self.assertIn('migration_services=["identity"]', output)
        self.assertIn("has_migrations=true", output)


if __name__ == "__main__":
    unittest.main()
