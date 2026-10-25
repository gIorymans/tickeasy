import importlib.util
import sys
import unittest
from pathlib import Path


SCRIPT_PATH = Path(__file__).with_name("detect-persistence.py")
SPEC = importlib.util.spec_from_file_location("detect_persistence", SCRIPT_PATH)
assert SPEC and SPEC.loader
DETECTOR = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = DETECTOR
SPEC.loader.exec_module(DETECTOR)


class DetectPersistenceTest(unittest.TestCase):
    def detect(self, files=(), migration_services=()):
        return DETECTOR.detect_persistence_services(list(files), list(migration_services))

    def test_unrelated_change_selects_nothing(self):
        result = self.detect(["README.md"])
        self.assertFalse(result["affected"])
        self.assertEqual(result["services"], [])

    def test_entity_change_selects_its_service(self):
        result = self.detect(
            ["services/identity/src/main/java/com/tickeasy/identity/model/entity/Account.java"]
        )
        self.assertEqual(result["services"], ["identity"])

    def test_service_pom_and_migration_test_select_service(self):
        result = self.detect(
            [
                "services/payment/pom.xml",
                "services/payment/src/test/java/com/tickeasy/payment/PaymentMigrationIT.java",
            ]
        )
        self.assertEqual(result["services"], ["payment"])

    def test_migration_policy_output_selects_service(self):
        result = self.detect([], ["booking"])
        self.assertEqual(result["services"], ["booking"])
        self.assertIn("migration", result["reasons"]["booking"])

    def test_migration_and_path_triggers_are_deduplicated(self):
        result = self.detect(
            ["services/booking/src/main/java/com/tickeasy/booking/model/entity/Order.java"],
            ["booking"],
        )
        self.assertEqual(result["services"], ["booking"])

    def test_common_jpa_change_selects_all_services(self):
        result = self.detect(
            ["libs/tickeasy-common/common-jpa/src/main/java/BaseEntity.java"]
        )
        self.assertEqual(result["services"], list(DETECTOR.POSTGRES_SERVICES))

    def test_root_pom_change_selects_all_services(self):
        result = self.detect(["pom.xml"])
        self.assertEqual(result["services"], list(DETECTOR.POSTGRES_SERVICES))

    def test_unknown_migration_service_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "Unknown migration"):
            self.detect([], ["catalog"])


if __name__ == "__main__":
    unittest.main()
