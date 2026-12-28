import json
from pathlib import Path

WORKSPACE_ROOT = Path("./generated_websites").resolve()
WORKSPACE_ROOT.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {
    ".html", ".htm", ".css", ".js", ".mjs", ".ts", ".tsx", ".jsx",
    ".json", ".svg", ".md", ".txt", ".xml", ".yaml", ".yml"
}


def _validate_extension(target_path: Path):
    """Blocks dotfiles (like .env) and non-frontend file extensions (like .py, .sh, .exe)."""
    if target_path.name.startswith(".") or target_path.suffix.lower() not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Security Error: File type '{target_path.name}' is not allowed.")


def _safe_path(relative_path: str, check_ext: bool = False) -> Path:
    """Keeps all file tools trapped inside generated_websites/ and blocks dangerous extensions."""
    if "\x00" in relative_path:
        raise ValueError("Security Error: Invalid null byte in path.")

    WORKSPACE_ROOT.mkdir(parents=True, exist_ok=True)
    target = (WORKSPACE_ROOT / relative_path).resolve()

    # 1. Block path traversal (e.g. "../.env" or "/etc/passwd")
    if not target.is_relative_to(WORKSPACE_ROOT):
        raise ValueError(f"Security Error: '{relative_path}' is outside the allowed workspace.")

    # 2. Block writing executable/backend files or dotfiles
    if check_ext:
        _validate_extension(target)

    return target



# --- Core File & Directory Tools ---

def create_dir(dir_path: str) -> str:
    """Creates a directory (and any parent folders) inside the workspace."""
    target = _safe_path(dir_path)
    target.mkdir(parents=True, exist_ok=True)
    return f"Directory created: {target.relative_to(WORKSPACE_ROOT)}"


def create_file(file_path: str, content: str = "") -> str:
    """Creates a new file with initial content. Fails if the file already exists."""
    target = _safe_path(file_path, check_ext=True)
    if target.exists():
        return f"Error: File '{file_path}' already exists. Use edit_file or write_file."
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return f"File created: {target.relative_to(WORKSPACE_ROOT)}"


def write_file(file_path: str, content: str) -> str:
    """Overwrites or creates a file with full content."""
    target = _safe_path(file_path, check_ext=True)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return f"File saved ({len(content)} chars): {target.relative_to(WORKSPACE_ROOT)}"



def read_file(file_path: str, start_line: int = 1, end_line: int | None = None) -> str:
    """Reads a file's content, optionally sliced by 1-based line numbers for large files."""
    target = _safe_path(file_path)
    if not target.exists() or not target.is_file():
        return f"Error: File '{file_path}' not found."

    lines = target.read_text(encoding="utf-8").splitlines()
    slice_end = end_line if end_line is not None else len(lines)
    selected = lines[max(0, start_line - 1):slice_end]
    return "\n".join(f"{i}: {line}" for i, line in enumerate(selected, start=start_line))


def list_files(dir_path: str = "") -> list[str]:
    """Lists all files and folders recursively inside the workspace or a subdirectory."""
    target = _safe_path(dir_path)
    if not target.exists() or not target.is_dir():
        return [f"Error: Directory '{dir_path}' not found."]

    items = []
    for path in sorted(target.rglob("*")):
        if "node_modules" in path.parts or ".git" in path.parts:
            continue
        rel = str(path.relative_to(WORKSPACE_ROOT))
        items.append(f"{rel}/" if path.is_dir() else rel)
    return items


# --- Senior Engineer Upgrade Tools ---

def edit_file(file_path: str, old_text: str, new_text: str) -> str:
    """Replaces an exact unique block of text in a file without rewriting the whole file."""
    target = _safe_path(file_path, check_ext=True)
    if not target.exists() or not target.is_file():
        return f"Error: File '{file_path}' not found."

    content = target.read_text(encoding="utf-8")
    count = content.count(old_text)
    if count == 0:
        return "Error: 'old_text' not found in file. Read the file first to match exact spacing."
    if count > 1:
        return f"Error: 'old_text' matched {count} times. Include more surrounding lines to make it unique."

    updated = content.replace(old_text, new_text, 1)
    target.write_text(updated, encoding="utf-8")
    return f"File updated: {target.relative_to(WORKSPACE_ROOT)}"


def move_or_rename(source_path: str, dest_path: str) -> str:
    """Moves or renames a file or directory inside the workspace."""
    src = _safe_path(source_path)
    dst = _safe_path(dest_path)
    if not src.exists():
        return f"Error: Source '{source_path}' does not exist."
    if dst.exists():
        return f"Error: Destination '{dest_path}' already exists."

    # Enforce extension allowlist when moving/renaming files (allow folders without extensions)
    if src.is_file():
        _validate_extension(dst)

    dst.parent.mkdir(parents=True, exist_ok=True)
    src.rename(dst)
    return f"Moved '{src.relative_to(WORKSPACE_ROOT)}' -> '{dst.relative_to(WORKSPACE_ROOT)}'"


def search_in_files(query: str, dir_path: str = "") -> list[str]:
    """Searches for a string across all text files in the workspace."""
    target = _safe_path(dir_path)
    if not target.exists():
        return [f"Error: Directory '{dir_path}' not found."]

    matches = []
    for path in sorted(target.rglob("*")):
        if not path.is_file() or "node_modules" in path.parts:
            continue
        try:
            for idx, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
                if query in line:
                    matches.append(f"{path.relative_to(WORKSPACE_ROOT)}:{idx}: {line.strip()}")
                    if len(matches) >= 50:
                        return matches
        except UnicodeDecodeError:
            continue
    return matches or ["No matches found."]


def validate_json_file(file_path: str) -> str:
    """Validates that a JSON file (such as package.json) has no syntax errors."""
    target = _safe_path(file_path)
    if not target.exists():
        return f"Error: File '{file_path}' not found."
    try:
        json.loads(target.read_text(encoding="utf-8"))
        return f"Valid JSON: {target.relative_to(WORKSPACE_ROOT)}"
    except json.JSONDecodeError as e:
        return f"JSON Syntax Error at line {e.lineno}, col {e.colno}: {e.msg}"
