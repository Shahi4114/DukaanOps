import pytest
from aitools.calculatortool import calculator  # Adjust module name if needed


# ==================== STRAIGHT CASES (HAPPY PATH) ====================

def test_basic_arithmetic_operations():
    """
    TC-CALC-01 | Straight Case: Basic operators (+, -, *, /, //, %, **)
    Verifies standard arithmetic operations return accurate int and float results.
    """
    assert calculator("2 + 3") == 5
    assert calculator("10 - 4") == 6
    assert calculator("6 * 7") == 42
    assert calculator("15 / 2") == 7.5
    assert calculator("15 // 2") == 7
    assert calculator("10 % 3") == 1
    assert calculator("2 ** 8") == 256


def test_operator_precedence_and_parentheses():
    """
    TC-CALC-02 | Straight Case: PEMDAS / BODMAS precedence & parentheses
    Verifies nested parentheses and operator precedence evaluate in the right order.
    """
    assert calculator("2 + 3 * 4") == 14
    assert calculator("(2 + 3) * 4") == 20
    assert calculator("((10 + 5) * 2) / 3") == 10


def test_whole_float_converts_to_int():
    """
    TC-CALC-03 | Straight Case: Whole float normalization
    Verifies expressions resulting in whole floats (e.g., 10.0) return an int (10).
    """
    result = calculator("10.0 / 2.0")
    assert result == 5
    assert isinstance(result, int)


def test_negative_and_decimal_numbers():
    """
    TC-CALC-04 | Straight Case: Unary minus, unary plus, and floating-point math
    Verifies negative operands and decimal inputs evaluate cleanly.
    """
    assert calculator("-5 + 12") == 7
    assert calculator("+5 * -3") == -15
    assert calculator("2.5 * 4.2") == pytest.approx(10.5)


def test_leading_and_trailing_whitespace():
    """
    TC-CALC-05 | Straight Case: Whitespace tolerance
    Verifies extra spaces around numbers and operators do not cause syntax errors.
    """
    assert calculator("   12   +   8   ") == 20


# ==================== MATH & INPUT EDGE CASES ====================

def test_division_by_zero_raises_value_error():
    """
    TC-CALC-06 | Edge Case: Division / Modulo by zero
    Verifies 10 / 0, 10 // 0, and 10 % 0 raise a clean ValueError instead of ZeroDivisionError.
    """
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("10 / 0")
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("10 // 0")
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("10 % 0")


def test_empty_or_whitespace_only_expression():
    """
    TC-CALC-07 | Edge Case: Empty or whitespace-only input
    Verifies blank strings raise ValueError cleanly.
    """
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("")
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("    ")


def test_malformed_syntax_expressions():
    """
    TC-CALC-08 | Edge Case: Broken syntax & unbalanced parentheses
    Verifies incomplete expressions like '2 +' or '(5 * 3' raise ValueError.
    """
    for bad_expr in ["2 +", "* 5", "(5 * 3", "5 + * 2", "10 /"]:
        with pytest.raises(ValueError, match="Invalid expression"):
            calculator(bad_expr)


def test_non_numeric_literals_rejected():
    """
    TC-CALC-09 | Edge Case: Strings, booleans, lists, and dicts
    Verifies non-number constants (like 'hello' + 'world' or [1] +) are blocked.
    """
    for non_math in ["'hello' + 'world'", "[1, 2] + [3]", "{'a': 1}", "True + True"]:
        with pytest.raises(ValueError, match="Invalid expression"):
            calculator(non_math)


# ==================== SECURITY & GUARDRAIL EDGE CASES ====================

def test_blocks_python_code_injection_and_builtins():
    """
    TC-CALC-10 | Security Guardrail: Arbitrary code execution & function calls
    Verifies __import__, eval, open, and builtins are strictly rejected.
    """
    malicious_payloads = [
        "__import__('os').system('ls')",
        "open('/etc/passwd').read()",
        "eval('2 + 2')",
        "print(123)",
        "abs(-5)",
    ]
    for payload in malicious_payloads:
        with pytest.raises(ValueError, match="Invalid expression"):
            calculator(payload)


def test_blocks_sandbox_escape_dunder_attributes():
    """
    TC-CALC-11 | Security Guardrail: Python object hierarchy sandbox escape
    Verifies classic eval() sandbox escapes using __class__ and __subclasses__ fail.
    """
    escape_payload = "().__class__.__base__.__subclasses__()"
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator(escape_payload)


def test_blocks_dos_huge_exponent():
    """
    TC-CALC-12 | Security Guardrail: CPU/Memory DoS via massive exponents
    Verifies exponents > 1000 (like 9 ** 9999999) are blocked immediately before computing.
    """
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("9 ** 9999999")
    with pytest.raises(ValueError, match="Invalid expression"):
        calculator("2 ** 1001")


def test_blocks_dos_expression_length_limit():
    """
    TC-CALC-13 | Security Guardrail: Oversized expression string (> 200 chars)
    Verifies excessively long expressions are rejected before AST parsing.
    """
    huge_expression = "1 + " * 60 + "1"  # 241 characters
    with pytest.raises(ValueError, match="Expression is too long"):
        calculator(huge_expression)
