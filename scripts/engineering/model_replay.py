"""Run local MLX template inference and compare exact text against a trusted record.

The score concerns page descriptions only. No approval, file retrieval or
engineering calculation is performed. The default report contains no source text.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path


def digest(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError("Missing regular model file")
    h = hashlib.sha256()
    with path.open("rb") as data:
        for chunk in iter(lambda: data.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def check_files(base, adapter, hashes):
    for group, folder, required in (("base", base, ("model.safetensors", "config.json", "tokenizer.json")),
                                    ("adapter", adapter, ("adapters.safetensors", "adapter_config.json"))):
        files = hashes[group]
        if not isinstance(files, dict) or not set(required).issubset(files):
            raise ValueError("Incomplete model receipt")
        for name, wanted in files.items():
            if (Path(name).name != name or name in ("", ".", "..") or "\\" in name
                    or ":" in name or digest(folder / name) != wanted):
                raise ValueError("Model files differ from the receipt")


def score(rows, predict):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Missing page records")
    seen = set()
    for row in rows:
        if not all(isinstance(row.get(key), str) and row[key].strip()
                   for key in ("prompt", "expected")):
            raise ValueError("Each page needs a prompt and an expected response")
        if row["prompt"] in seen:
            raise ValueError("Duplicate prompt")
        seen.add(row["prompt"])
    predictions = [predict(row["prompt"]) for row in rows]
    wrong = [i for i, (row, answer) in enumerate(zip(rows, predictions), 1)
             if answer != row["expected"]]
    result = dict(measure="exact_page_text", total=len(rows), matched=len(rows) - len(wrong),
                  different_rows=wrong, engineering_accuracy=None, may_issue=False)
    return result, predictions


def local_predictor(base, adapter):
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
    from mlx_lm import generate, load
    from mlx_lm.sample_utils import make_sampler

    model, tokenizer = load(str(base), adapter_path=str(adapter))
    sampler = make_sampler(temp=0.0)

    def predict(question):
        prompt = tokenizer.apply_chat_template([dict(role="user", content=question)],
                                                tokenize=False, add_generation_prompt=True)
        return generate(model, tokenizer, prompt=prompt, max_tokens=75,
                        sampler=sampler, verbose=False)
    return predict


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--output", type=Path, help="Write new private JSON outside Git")
    args = parser.parse_args()
    path = args.record.resolve(strict=True)
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("format") != "template-replay/1" or data.get("may_issue") is not False:
        parser.error("Only review-only replay records are supported")
    base, adapter = args.base.resolve(strict=True), path.parent / "adapter"
    check_files(base, adapter, data["hashes"])
    if args.output and (args.output.is_symlink() or
                        any((p / ".git").exists() for p in args.output.resolve().parents)):
        parser.error("Write to a new private file outside Git")
    result, predictions = score(data["rows"], local_predictor(base, adapter))
    if args.output:
        with args.output.open("x", encoding="utf-8") as stream:
            json.dump(predictions, stream, ensure_ascii=False, indent=2)
    print(json.dumps(result, indent=2))
    return int(bool(result["different_rows"]))


if __name__ == "__main__":
    raise SystemExit(main())
