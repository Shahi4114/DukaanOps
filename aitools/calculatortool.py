import ast
import operator

_OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}

def _safe_eval(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return node.value
    elif isinstance(node, ast.BinOp) and type(node.op) in _OPERATORS:
        left = _safe_eval(node.left)
        right = _safe_eval(node.right)
        # Guardrail: prevent CPU/memory freeze from massive exponents like 9**9**9
        if isinstance(node.op, ast.Pow) and right > 1000:
            raise ValueError("Exponent too large.")
        return _OPERATORS[type(node.op)](left, right)
    elif isinstance(node, ast.UnaryOp) and type(node.op) in _OPERATORS:
        return _OPERATORS[type(node.op)](_safe_eval(node.operand))
    else:
        raise ValueError("Unsupported operation in expression.")

def calculator(expression: str) -> int | float:
    """
    Evaluates a basic mathematical expression safely without eval().
    After using the calculator tool, explain the answer naturally.

    Args:
        expression (str): The mathematical expression to evaluate (e.g., "25 * 4 + 10").
    """
    print(f"🛠️ TOOL CALLED -> calculate('{expression}')")
    if len(expression) > 200:
        raise ValueError("Expression is too long.")
    try:
        tree = ast.parse(expression.strip(), mode="eval")
        result = _safe_eval(tree.body)
        return int(result) if isinstance(result, int) or result.is_integer() else float(result)
    except Exception:
        raise ValueError(f"Invalid expression: {expression}")
