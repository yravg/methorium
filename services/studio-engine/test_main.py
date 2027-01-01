"""Unit tests for services/studio-engine/main.py (runs with stdlib unittest)."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import main as engine  # noqa: E402


class StudioEngineTests(unittest.TestCase):
    def test_validate_model_name_accepts_safe_ids(self) -> None:
        self.assertEqual(engine.validate_model_name("b04-spreader_v1"), "b04-spreader_v1")

    def test_validate_model_name_blocks_traversal(self) -> None:
        for bad in ("../etc/passwd", "a/b", "a\\b", "", ".hidden", "x" * 65):
            with self.assertRaises(engine.StudioValidationError):
                engine.validate_model_name(bad)

    def test_validate_step_filename_blocks_traversal(self) -> None:
        self.assertEqual(engine.validate_step_filename("spreader-01.step"), "spreader-01.step")
        for bad in ("../secret.step", "sub/a.step", "a.glb", "foo..bar.step", "a\\b.step"):
            with self.assertRaises(engine.StudioValidationError):
                engine.validate_step_filename(bad)

    def test_validate_python_script_blocks_shell_escapes(self) -> None:
        ok_script = "from build123d import *\nwith BuildPart() as p:\n    Box(1,1,1)\n"
        self.assertEqual(engine.validate_python_script(ok_script), ok_script)
        for bad in (
            "",
            "import subprocess\nsubprocess.run(['ls'])",
            "import os\nos.system('id')",
            "import shutil\nshutil.rmtree('/')",
        ):
            with self.assertRaises(engine.StudioValidationError):
                engine.validate_python_script(bad)

    def test_export_workflow_copies_step_and_writes_fictional_seq(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            samples = root / "samples" / "generated"
            solvers = root / "services" / "solvers" / "input"
            samples.mkdir(parents=True)
            step_content = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('AP214'));\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n"
            (samples / "padeye-demo.step").write_text(step_content, encoding="utf-8")

            result = engine.export_workflow_files("padeye-demo", samples_dir=samples, solvers_dir=solvers)
            self.assertEqual(result["cad_autoload_url"], "/?mode=cad&step=padeye-demo.step")
            self.assertTrue((solvers / "padeye-demo.step").is_file())
            seq_path = samples / "padeye-demo.seq.json"
            self.assertTrue(seq_path.is_file())
            seq = json.loads(seq_path.read_text(encoding="utf-8"))
            self.assertIs(seq["fictional"], True)
            self.assertEqual(seq["id"], "padeye-demo")
            self.assertGreaterEqual(len(seq["steps"]), 4)

    def test_resolve_generated_step_only_reads_allowed_folders(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            samples = root / "samples" / "generated"
            solvers = root / "services" / "solvers" / "input"
            public = root / "public" / "generated"
            samples.mkdir(parents=True)
            solvers.mkdir(parents=True)
            public.mkdir(parents=True)
            (root / "outside.step").write_text("secret", encoding="utf-8")
            (solvers / "allowed.step").write_text("ok", encoding="utf-8")

            resolved = engine.resolve_generated_step_path("allowed.step", samples, solvers, public)
            self.assertEqual(resolved.name, "allowed.step")

            with self.assertRaises(FileNotFoundError):
                engine.resolve_generated_step_path("outside.step", samples, solvers, public)
            with self.assertRaises(engine.StudioValidationError):
                engine.resolve_generated_step_path("../outside.step", samples, solvers, public)

    def test_list_projects_combines_fictional_samples_and_generated(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            samples = root / "samples"
            gen_samples = samples / "generated"
            pub_gen = root / "public" / "generated"
            solvers = root / "services" / "solvers" / "input"
            for d in (samples, gen_samples, pub_gen, solvers):
                d.mkdir(parents=True)

            (samples / "jacket-lift.seq.json").write_text(
                json.dumps({"id": "jacket-lift", "title": "Jacket Lift Sample", "fictional": True}),
                encoding="utf-8",
            )
            (gen_samples / "studio-demo.step").write_text("ISO-10303-21;\nEND-ISO-10303-21;\n", encoding="utf-8")
            (pub_gen / "studio-demo.glb").write_bytes(b"glTF")

            projects = engine.list_projects(samples, gen_samples, pub_gen, solvers)
            by_id = {p["id"]: p for p in projects}
            self.assertIn("jacket-lift", by_id)
            self.assertEqual(by_id["jacket-lift"]["source"], "fictional_sample")
            self.assertTrue(by_id["jacket-lift"]["fictional"])

            self.assertIn("studio-demo", by_id)
            self.assertEqual(by_id["studio-demo"]["source"], "generated")
            self.assertTrue(by_id["studio-demo"]["has_step"])
            self.assertTrue(by_id["studio-demo"]["has_glb"])
            self.assertEqual(by_id["studio-demo"]["cad_autoload_url"], "/?mode=cad&step=studio-demo.step")

    def test_get_project_detail_finds_existing_and_rejects_missing_or_bad(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            samples = root / "samples"
            gen = samples / "generated"
            pub = root / "public" / "generated"
            solvers = root / "services" / "solvers" / "input"
            for d in (samples, gen, pub, solvers):
                d.mkdir(parents=True)
            (gen / "spreader-demo.step").write_text("ISO-10303-21;\n", encoding="utf-8")

            detail = engine.get_project_detail("spreader-demo", samples, gen, pub, solvers)
            self.assertEqual(detail["id"], "spreader-demo")
            self.assertTrue(detail["has_step"])

            with self.assertRaises(FileNotFoundError):
                engine.get_project_detail("nonexistent-model", samples, gen, pub, solvers)
            with self.assertRaises(engine.StudioValidationError):
                engine.get_project_detail("../bad", samples, gen, pub, solvers)

    def test_validate_project_payload_checks_syntax_and_security(self) -> None:
        good = engine.validate_project_payload(
            "demo-beam",
            step_name="demo-beam.step",
            script="from build123d import *\nwith BuildPart() as p:\n    Box(4, 1, 1)\n",
        )
        self.assertTrue(good["ok"])
        self.assertEqual(good["errors"], [])
        self.assertEqual(good["line_count"], 3)

        bad_syntax = engine.validate_project_payload(
            "demo-beam",
            script="from build123d import *\ndef broken(:\n    pass\n",
        )
        self.assertFalse(bad_syntax["ok"])
        self.assertTrue(any("syntax error" in e.lower() for e in bad_syntax["errors"]))

        bad_sec = engine.validate_project_payload(
            "../evil",
            step_name="../evil.step",
            script="import subprocess\nsubprocess.run(['id'])\n",
        )
        self.assertFalse(bad_sec["ok"])
        self.assertEqual(len(bad_sec["errors"]), 3)

    def test_evaluate_stability_metrics_pass_and_fail_thresholds(self) -> None:
        passed = engine.evaluate_stability_metrics(
            model_name="studio-jacket",
            peak_tilt_deg=2.14,
            lateral_slip_m=0.055,
            residual_oscillation_deg=0.22,
            settle_time_s=1.45,
            lateral_force_kn=50.0,
        )
        self.assertTrue(passed["ok"])
        self.assertTrue(passed["stable"])
        self.assertEqual(passed["residual_oscillation_deg"], 0.22)
        self.assertEqual(passed["settle_time_s"], 1.45)
        self.assertTrue(all(passed["checks"].values()))

        failed = engine.evaluate_stability_metrics(
            model_name="tall-jacket",
            peak_tilt_deg=12.6,
            lateral_slip_m=0.62,
            residual_oscillation_deg=1.95,
            settle_time_s=2.0,
            lateral_force_kn=200.0,
        )
        self.assertFalse(failed["stable"])
        self.assertFalse(failed["checks"]["tilt_pass"])
        self.assertFalse(failed["checks"]["slip_pass"])
        self.assertFalse(failed["checks"]["oscillation_pass"])

    def test_run_mujoco_stability_test_validates_name_and_handles_missing_runtime(self) -> None:
        with self.assertRaises(engine.StudioValidationError):
            engine.run_mujoco_stability_test("../bad-model", 50.0)
        res = engine.run_mujoco_stability_test("studio-jacket", 50.0)
        self.assertEqual(res["model_name"], "studio-jacket")
        if not res["ok"]:
            self.assertIn("mujoco", res["error"].lower())
        else:
            self.assertIn("residual_oscillation_deg", res)
            self.assertIn("settle_time_s", res)

    def test_export_workflow_includes_provenance_and_handles_missing_step(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            samples = root / "samples" / "generated"
            solvers = root / "services" / "solvers" / "input"
            samples.mkdir(parents=True)

            with self.assertRaises(FileNotFoundError):
                engine.export_workflow_files("missing-model", samples_dir=samples, solvers_dir=solvers)

            (samples / "jacket-b.step").write_text("ISO-10303-21;\nEND-ISO-10303-21;\n", encoding="utf-8")
            out = engine.export_workflow_files("jacket-b", samples_dir=samples, solvers_dir=solvers)
            self.assertTrue(out["ok"])
            self.assertTrue(out["fictional"])
            self.assertEqual(out["provenance"], "FICTIONAL SAMPLE")
            self.assertEqual(out["solver_step_rel"], "services/solvers/input/jacket-b.step")
            self.assertEqual(out["seq_rel"], "samples/generated/jacket-b.seq.json")

    def test_validate_seq_payload_accepts_valid_and_flags_errors(self) -> None:
        valid = engine.validate_seq_payload(
            {
                "fictional": True,
                "steps": [
                    {"id": "s1", "title": "Lift off", "duration": 15},
                    {"id": "s2", "title": "Set down", "duration": 20},
                ],
            }
        )
        self.assertTrue(valid["ok"])
        self.assertEqual(valid["step_count"], 2)
        self.assertEqual(valid["total_duration_min"], 35.0)

        invalid = engine.validate_seq_payload(
            {
                "fictional": False,
                "steps": [
                    {"id": "s1", "duration": 10},
                    {"id": "s1", "duration": -5},
                ],
            }
        )
        self.assertFalse(invalid["ok"])
        paths = [i["path"] for i in invalid["issues"]]
        self.assertIn("fictional", paths)
        self.assertIn("steps.1.id", paths)
        self.assertIn("steps.1.duration", paths)

    def test_evaluate_crane_chart_interpolates_and_classifies_status(self) -> None:
        at40 = engine.evaluate_crane_chart(40.0, 1292.5, 1.25)
        self.assertEqual(at40["swl_t"], 2500.0)
        self.assertEqual(at40["status"], "PASS")

        at48 = engine.evaluate_crane_chart(48.0, 1700.0, 1.25)
        self.assertEqual(at48["swl_t"], 1920.0)
        self.assertEqual(at48["status"], "WARN")

        over = engine.evaluate_crane_chart(65.0, 1200.0, 1.25)
        self.assertEqual(over["swl_t"], 950.0)
        self.assertEqual(over["status"], "FAIL")

        with self.assertRaises(engine.StudioValidationError):
            engine.evaluate_crane_chart(-5.0, 1000.0, 1.25)

    def test_evaluate_mesh_convergence_classifies_pass_and_warn(self) -> None:
        ok = engine.evaluate_mesh_convergence(377.0, 402.9, 412.0)
        self.assertTrue(ok["ok"])
        self.assertTrue(ok["converged"])
        self.assertEqual(ok["status"], "PASS")
        self.assertLess(ok["fine_vs_medium_delta_pct"], 3.0)

        warn = engine.evaluate_mesh_convergence(340.0, 380.0, 412.0)
        self.assertFalse(warn["converged"])
        self.assertEqual(warn["status"], "WARN")

    def test_evaluate_joint_hotspot_extrapolates_and_checks_mesh_gate(self) -> None:
        passed = engine.evaluate_joint_hotspot(162.8, 96.4, 58.4, 0.41, 2.4e-4, 3.1e-4)
        self.assertTrue(passed["ok"])
        self.assertAlmostEqual(passed["hot_spot_mpa"], 189.36, places=1)
        self.assertEqual(passed["gate_status"], "PASS")

        failed = engine.evaluate_joint_hotspot(162.8, 96.4, 58.4, 0.21, 2.4e-4, 3.1e-4)
        self.assertEqual(failed["gate_status"], "FAIL")
        self.assertFalse(failed["jacobian_pass"])


if __name__ == "__main__":
    unittest.main()
