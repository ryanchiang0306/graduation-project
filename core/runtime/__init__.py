"""core.runtime — Alice / Bob 的共用流程,以及單機與兩台電腦的傳輸層。"""
from .party import Outcome, new_run_id, run_alice, run_bob, wait_for_params

__all__ = ["Outcome", "new_run_id", "run_alice", "run_bob", "wait_for_params"]
