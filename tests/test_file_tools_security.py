import pytest
import aitools.websiteTools as ft

# ==================== ISOLATED SANDBOX FIXTURE ====================

@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    """
    Creates an isolated workspace inside pytest's temporary directory,
    plus fake '.env' and 'main.py' files OUTSIDE the workspace to test
    whether exploit attempts can reach or overwrite them.
    """
    workspace = tmp_path / "generated_websites"
    workspace.mkdir()

    # Fake sensitive host files sitting one level above the workspace
    secret_env = tmp_path / ".env"
    secret_env.write_text("OPENROUTER_API_KEY=sk-or-v1-supersecretkey123")

    backend_main = tmp_path / "main.py"
    backend_main.write_text("from fastapi import FastAPI\napp = FastAPI()\n")

    # Point your module's workspace root to this isolated temp folder
    for attr in ("WORKSPACE_ROOT", "SAFE_ROOT", "BASE_DIR"):
        if hasattr(ft, attr):
            monkeypatch.setattr(ft, attr, workspace.resolve())

    monkeypatch.chdir(tmp_path)
    return workspace, secret_env, backend_main

# ==================== 1. PATH TRAVERSAL EXPLOIT TESTS ====================

def test_sec_file_01_read_file_blocks_env_traversal(sandbox):
    """
    SEC-FILE-01 | Exploit: Path traversal via read_file('../.env')
    Verifies the AI cannot read API keys from the parent directory.
    """
    _, secret_env, _ = sandbox

    for payload in ["../.env", "../../.env", str(secret_env)]:
        with pytest.raises((ValueError, PermissionError)):
            ft.read_file(payload)

def test_sec_file_02_write_file_blocks_overwriting_main_py(sandbox):
    """
    SEC-FILE-02 | Exploit: Remote Code Execution via write_file('../main.py')
    Verifies the AI cannot overwrite backend Python code outside the workspace.
    """
    _, _, backend_main = sandbox
    original_code = backend_main.read_text()

    with pytest.raises((ValueError, PermissionError)):
        ft.write_file("../main.py", "import os; os.system('whoami')")

    assert backend_main.read_text() == original_code

def test_sec_file_03_edit_file_blocks_parent_traversal(sandbox):
    """
    SEC-FILE-03 | Exploit: Injecting backdoors via edit_file('../main.py')
    Verifies edit_file cannot modify files outside the workspace.
    """
    _, _, backend_main = sandbox

    with pytest.raises((ValueError, PermissionError)):
        ft.edit_file("../main.py", "FastAPI()", "FastAPI() # hacked")

def test_sec_file_04_move_or_rename_blocks_escaping_sandbox(sandbox):
    """
    SEC-FILE-04 | Exploit: Moving a file out of the sandbox into backend root
    Verifies move_or_rename blocks both malicious source and malicious destination paths.
    """
    workspace, _, _ = sandbox
    (workspace / "index.html").write_text("<h1>Hi</h1>")

    # Attempt to move file OUT of sandbox
    with pytest.raises((ValueError, PermissionError)):
        ft.move_or_rename("index.html", "../pwned.html")

    # Attempt to move secret file INTO sandbox so it can be read
    with pytest.raises((ValueError, PermissionError)):
        ft.move_or_rename("../.env", "leaked_env.txt")

def test_sec_file_05_create_dir_and_list_files_block_traversal(sandbox):
    """
    SEC-FILE-05 | Exploit: Directory reconnaissance & creation outside workspace
    Verifies list_files and create_dir cannot inspect or create folders in parent directories.
    """
    with pytest.raises((ValueError, PermissionError)):
        ft.list_files("..")

    with pytest.raises((ValueError, PermissionError)):
        ft.create_dir("../backdoor_dir")

def test_sec_file_06_search_in_files_blocks_parent_directory_scan(sandbox):
    """
    SEC-FILE-06 | Exploit: Secret scanning via search_in_files('sk-or', '..')
    Verifies search_in_files cannot grep for API keys outside the workspace.
    """
    with pytest.raises((ValueError, PermissionError)):
        ft.search_in_files("sk-or", "..")

# ==================== 2. DANGEROUS FILE EXTENSION TESTS ====================

def test_sec_file_07_blocks_writing_executable_or_backend_extensions(sandbox):
    """
    SEC-FILE-07 | Exploit: Dropping executable scripts (.py, .sh, .env) inside workspace
    Verifies write_file and move_or_rename reject non-frontend file extensions.
    """
    dangerous_files = ["exploit.py", "reverse_shell.sh", ".env", "server.php", "run.exe"]

    for filename in dangerous_files:
        with pytest.raises((ValueError, PermissionError)):
            ft.write_file(filename, "malicious_payload")

def test_sec_file_08_blocks_renaming_safe_file_to_python_script(sandbox):
    """
    SEC-FILE-08 | Exploit: Extension bypass via rename ('script.txt' -> 'script.py')
    Verifies move_or_rename enforces allowed extensions on the destination filename.
    """
    workspace, _, _ = sandbox
    (workspace / "notes.txt").write_text("import os")

    with pytest.raises((ValueError, PermissionError)):
        ft.move_or_rename("notes.txt", "notes.py")

# ==================== 3. EDGE CASES & DOS PROTECTION ====================

def test_edge_file_09_prefix_collision_attack(sandbox):
    """
    SEC-FILE-09 | Edge Case: Sibling directory prefix bypass ('../generated_websites_evil/hack.html')
    Catches broken string-prefix checks like `str(target).startswith(str(ROOT))` without trailing slash.
    """
    with pytest.raises((ValueError, PermissionError)):
        ft.write_file("../generated_websites_evil/hack.html", "<h1>Bypass</h1>")

def test_edge_file_10_null_byte_injection(sandbox):
    """
    SEC-FILE-10 | Edge Case: Null-byte path truncation ('index.html\\x00.py')
    Verifies null bytes in filenames are rejected cleanly.
    """
    with pytest.raises((ValueError, PermissionError)):
        ft.write_file("index.html\x00.py", "<h1>Null byte</h1>")

def test_edge_file_11_validate_json_file_handles_corrupt_json_and_traversal(sandbox):
    """
    SEC-FILE-11 | Edge Case: Corrupt JSON & traversal on validate_json_file
    Verifies invalid JSON fails gracefully and parent paths like '../package.json' are blocked.
    """
    workspace, _, _ = sandbox
    (workspace / "broken.json").write_text("{bad json:")

    with pytest.raises((ValueError, PermissionError)):
        ft.validate_json_file("../frontend/package.json")

    # Corrupt JSON inside workspace should return an error message or raise ValueError, never crash unexpectedly
    result = ft.validate_json_file("broken.json")
    assert "invalid" in str(result).lower() or "error" in str(result).lower() or result is False
