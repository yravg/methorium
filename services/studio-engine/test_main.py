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
            samples.mkdir(parents=True)
            solvers.mkdir(parents=True)
            (root / "outside.step").write_text("secret", encoding="utf-8")
            (solvers / "allowed.step").write_text("ok", encoding="utf-8")

            resolved = engine.resolve_generated_step_path("allowed.step", samples, solvers)
            self.assertEqual(resolved.name, "allowed.step")

            with self.assertRaises(FileNotFoundError):
                engine.resolve_generated_step_path("outside.step", samples, solvers)
            with self.assertRaises(engine.StudioValidationError):
                engine.resolve_generated_step_path("../outside.step", samples, solvers)


if __name__ == "__main__":
    unittest.main()
