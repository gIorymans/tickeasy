import importlib.util
import sys
import unittest
from pathlib import Path


SCRIPT_PATH = Path(__file__).with_name("detect-affected.py")
SPEC = importlib.util.spec_from_file_location("detect_affected", SCRIPT_PATH)
assert SPEC and SPEC.loader
DETECTOR = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = DETECTOR
SPEC.loader.exec_module(DETECTOR)


class DetectAffectedTest(unittest.TestCase):
    def module(self, artifact, path, dependencies=()):
        return DETECTOR.MavenModule(
            artifact=artifact,
            path=path,
            dependencies=frozenset(dependencies),
        )

    def test_service_change_is_isolated(self):
        services = {
            "booking": self.module(
                "booking-service", "services/booking", ("common-web",)
            ),
            "payment": self.module(
                "payment-service", "services/payment", ("common-web",)
            ),
        }
        common = {
            "common-web": self.module("common-web", "libs/tickeasy-common/common-web")
        }

        result = DETECTOR.detect_affected(
            ["services/booking/src/Booking.java"], common, services, False
        )

        self.assertEqual(result["backend_services"], ["booking"])
        self.assertEqual(result["backend"][0]["image"], "booking-service")
        self.assertEqual(
            result["backend"][0]["dockerfile"], "services/booking/Dockerfile"
        )

    def test_new_pom_dependency_is_discovered_without_a_manual_matrix(self):
        common = {
            "common-core": self.module(
                "common-core", "libs/tickeasy-common/common-core"
            ),
            "common-web": self.module(
                "common-web",
                "libs/tickeasy-common/common-web",
                ("common-core",),
            ),
        }
        services = {
            "booking": self.module(
                "booking-service", "services/booking", ("common-web",)
            ),
            "payment": self.module("payment-service", "services/payment"),
        }

        before = DETECTOR.detect_affected(
            ["libs/tickeasy-common/common-core/src/Core.java"],
            common,
            services,
            False,
        )
        services["payment"] = self.module(
            "payment-service", "services/payment", ("common-web",)
        )
        after = DETECTOR.detect_affected(
            ["libs/tickeasy-common/common-core/src/Core.java"],
            common,
            services,
            False,
        )

        self.assertEqual(before["backend_services"], ["booking"])
        self.assertEqual(after["backend_services"], ["booking", "payment"])

    def test_common_module_without_consumers_is_still_built(self):
        common = {
            "common-grpc": self.module(
                "common-grpc", "libs/tickeasy-common/common-grpc"
            )
        }
        services = {
            "booking": self.module("booking-service", "services/booking")
        }

        result = DETECTOR.detect_affected(
            ["libs/tickeasy-common/common-grpc/src/Grpc.java"],
            common,
            services,
            False,
        )

        self.assertEqual(result["backend_services"], [])
        self.assertEqual(
            result["backend_modules"], "libs/tickeasy-common/common-grpc"
        )
        self.assertTrue(result["backend_changed"])

    def test_dot_prefixed_paths_keep_their_prefix(self):
        self.assertEqual(
            DETECTOR.normalize_changed_file("./.github/workflows/ci.yml"),
            ".github/workflows/ci.yml",
        )
        self.assertEqual(
            DETECTOR.normalize_changed_file(".mvn/extensions.xml"),
            ".mvn/extensions.xml",
        )

    def test_frontend_and_docs_do_not_select_images(self):
        result = DETECTOR.detect_affected(
            ["apps/web/app/page.tsx"], {}, {}, False
        )
        self.assertTrue(result["frontend"])
        self.assertEqual(result["backend"], [])

        result = DETECTOR.detect_affected(["README.md"], {}, {}, False)
        self.assertFalse(result["frontend"])
        self.assertEqual(result["backend"], [])


if __name__ == "__main__":
    unittest.main()
