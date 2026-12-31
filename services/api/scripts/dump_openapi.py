"""Dump the FastAPI OpenAPI document + generated TS path/operation types.

Usage (from services/api): .venv/bin/python scripts/dump_openapi.py
Writes docs/openapi.json and src/services/api-types.ts in the repo root.
No network, no database needed.
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[3]


def main() -> None:
    spec = app.openapi()
    (ROOT / "docs" / "openapi.json").write_text(json.dumps(spec, indent=2) + "\n")
    operations = []
    for path, methods in sorted(spec["paths"].items()):
        for method, operation in sorted(methods.items()):
            if method not in {"get", "post", "put", "patch", "delete"}:
                continue
            operations.append((method.upper(), path, operation.get("operationId", "")))
    lines = [
        "/**",
        " * GENERATED from the FastAPI OpenAPI document — do not edit by hand.",
        " * Regenerate: cd services/api && .venv/bin/python scripts/dump_openapi.py",
        " * Source of truth: docs/openapi.json (same generation run).",
        " * The API adapter's wire interfaces mirror these operations; contract",
        " * changes are versioned in docs/INTEGRATION_MATRIX_5.8.md.",
        " */",
        "",
        "export type ApiOperation =",
    ]
    for method, path, operation_id in operations:
        lines.append(f'  | {{ method: "{method}"; path: "{path}"; operationId: "{operation_id}" }}')
    lines[-1] += ";"
    lines += [
        "",
        "export type ApiPath = ApiOperation[\"path\"];",
        "export type ApiOperationId = ApiOperation[\"operationId\"];",
        "",
        f"export const API_OPERATION_COUNT = {len(operations)};",
        "",
    ]
    (ROOT / "src" / "services" / "api-types.ts").write_text("\n".join(lines))
    print(f"openapi paths={len(spec['paths'])} operations={len(operations)}")


if __name__ == "__main__":
    main()
