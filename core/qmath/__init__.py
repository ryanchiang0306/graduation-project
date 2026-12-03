"""core.qmath — 量子態的純數學運算。

不持有任何態;誰持有態是 core.substrate 的事。
qubit 索引 0 = 張量積最左邊 = 最高位元。
"""
from .linalg import (
    DTYPE,
    I2,
    TOL,
    H,
    X,
    Y,
    Z,
    basis_state,
    is_normalized,
    is_unitary,
    kron,
    n_qubits_of,
    norm,
)
from .ops import (
    Basis,
    MeasureResult,
    apply_gate,
    is_density_matrix,
    measure,
    probabilities,
    purity,
    reduced_density,
)
from .serialize import complex_rows_to_array, matrix_from_json, matrix_to_json, vector_from_json

__all__ = [
    "DTYPE", "TOL", "H", "I2", "X", "Y", "Z",
    "basis_state", "is_normalized", "is_unitary", "kron", "n_qubits_of", "norm",
    "Basis", "MeasureResult", "apply_gate", "is_density_matrix", "measure",
    "probabilities", "purity", "reduced_density",
    "complex_rows_to_array", "matrix_from_json", "matrix_to_json", "vector_from_json",
]
