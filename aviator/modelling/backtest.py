"""Offline only. Never train on synthetic data or shuffle chronological folds.

Pure-sequence improvements over .97/x are PROVISIONAL until lower walk-forward
Brier score is demonstrated. Client prefixes alone do not provide an edge.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
import os
import random
import statistics
import subprocess
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

TARGETS = (1.05, 1.1, 1.2, 1.5, 2, 3, 5, 10, 25, 100)
MIN_TRAIN = 25_000
MIN_OOS = 5_000

@dataclass(frozen=True)
class Round:
    id: str
    timestamp: str
    crash: float
    operator: str
    round_no: str
    gap_ms: int | None = None


def load_verified(path: Path) -> tuple[list[Round], dict[str, object]]:
    """Recompute SHA-256/SHA-512 from source evidence; don't trust verified=True."""
    records = json.loads(path.read_text())
    if not isinstance(records, list):
        raise ValueError('Expected array of source rounds with seed evidence')
    valid: list[Round] = []
    seen: set[tuple[str, str]] = set()
    duplicates = mismatches = gaps = 0
    for row in records:
        identity = (row['operator_id'], row['round_no'])
        if identity in seen:
            duplicates += 1
            continue
        seen.add(identity)
        server, clients = row['server_seed'], row['client_seeds']
        if not isinstance(server, str) or len(clients) != 3 or not all(isinstance(c, str) for c in clients):
            raise ValueError('Missing full seed inputs')
        variant = row['variant']
        if variant not in ('spribe', 'studio'):
            raise ValueError('Unresolved variant')
        data = server + ''.join(clients) if variant == 'spribe' else ''.join(clients) + server
        h = int(hashlib.sha512(data.encode()).hexdigest()[:13], 16)
        cents = max(100, ((97 if variant == 'spribe' else 96) * 2**52) // (2**52-h))
        commitment = hashlib.sha256(server.encode()).hexdigest()
        if commitment != row['hash_sha256_commitment'] or abs(cents/100-float(row['crash_claimed'])) > .00001:
            mismatches += 1
            continue
        timestamp = row['round_ts']
        datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
        gap = row.get('gap_ms')
        if gap is not None and gap > 10_000:
            gaps += 1
        valid.append(Round(row['id'], timestamp, cents/100, identity[0], identity[1], gap))
    valid.sort(key=lambda r: datetime.fromisoformat(r.timestamp.replace('Z', '+00:00')))
    operators = {r.operator for r in valid}
    variants = {r['variant'] for r in records}
    if len(operators) > 1 or len(variants) > 1:
        raise ValueError('Each configuration must use a single operator and variant')
    return valid, {'variant': next(iter(variants),None), 'coverage': len(valid), 'duplicates': duplicates, 'mismatches': mismatches,
                   'mismatch_rate': mismatches / len(seen) if seen else 0,
                   'gaps_over_10s': gaps, 'missing_gap_metadata': sum(r.gap_ms is None for r in valid)}


def splits(size: int, train: int = MIN_TRAIN, oos: int = MIN_OOS):
    if train < MIN_TRAIN or oos < MIN_OOS or size < train + oos:
        raise ValueError('Requires 25,000 verified training and 5,000 out-of-sample rounds')
    for start in range(train, size - oos + 1, oos):
        yield range(0, start), range(start, start + oos)


def brier(probabilities: list[list[float]], observed: list[float]) -> float:
    if not observed or len(probabilities) != len(observed):
        raise ValueError('Probability and observation lengths must match')
    return statistics.fmean((p - (crash >= target)) ** 2
        for curve, crash in zip(probabilities, observed, strict=True)
        for p, target in zip(curve, TARGETS, strict=True))


def posterior(history: list[float], retention: float = .97) -> list[float]:
    return [(sum(c >= t for c in history) + 1000 * retention/t) / (len(history) + 1000) for t in TARGETS]


def walk_forward(rounds: list[Round], retention: float = .97) -> tuple[list[float], dict[str, object]]:
    """A fold's model sees only indices strictly before its evaluation period."""
    observed: list[float] = []
    baseline_curves: list[list[float]] = []
    residual_curves: list[list[float]] = []
    fold_metadata = []
    for training, testing in splits(len(rounds)):
        history = [rounds[i].crash for i in training]
        tier0 = posterior(history, retention)
        # PROVISIONAL decile-state transition model, fitted ONLY on this fold's
        # training observations. Uniform prior prevents empty-state certainty.
        boundaries = statistics.quantiles(history,n=10,method='inclusive')
        def state(crash): return sum(crash > b for b in boundaries)
        bins = [[] for _ in range(10)]
        for previous, following in zip(history[:-1],history[1:],strict=True):
            bins[state(previous)].append(following)
        curves = [posterior(bucket,retention) for bucket in bins]
        for i in testing:
            observed.append(rounds[i].crash)
            baseline_curves.append(tier0)
            # Previous observed test outcome is available at prediction time;
            # current/future outcomes are NEVER features.
            residual_curves.append(curves[state(rounds[i-1].crash)])
        fold_metadata.append({'train_end_exclusive': training.stop, 'test_start': testing.start, 'test_end_exclusive': testing.stop})
    candidate_score = brier(residual_curves, observed)
    baseline_score = brier(baseline_curves, observed)
    # These are evaluation folds, not a separate final selection holdout. Report
    # improvement but never authorize a live model on reused evaluation data.
    return observed, {'folds': fold_metadata, 'baseline_brier': baseline_score,
        'candidate_brier': candidate_score, 'candidate_beats_baseline': candidate_score < baseline_score,
        'enabled': False, 'reason': 'PROVISIONAL: requires independent selection holdout and persisted model artifact'}


def ruin_mc(returns: list[float], sessions: int = 10_000, horizon: int | None = None, seed: int = 42) -> float:
    """Vectorized bootstrap, fixed fractional stake; ruin = <=1% initial bankroll.

    Reproducible, no impossible probability=0 claims from an empty dataset.
    """
    import numpy as np
    if not returns:
        raise ValueError('No returns')
    rng = np.random.default_rng(seed)
    horizon = horizon or len(returns)
    ruined = 0
    log_returns = np.log1p(np.asarray(returns, dtype=float))
    for start in range(0, sessions, 250):
        count = min(250, sessions-start)
        draws = rng.choice(log_returns, size=(count, horizon))
        ruined += int(np.any(np.cumsum(draws, axis=1) <= math.log(.01), axis=1).sum())
    return ruined/sessions


def evaluate(crashes: list[float], target: float, fraction: float, name: str, random_stake: bool = False, simulations: int = 10_000):
    if target <= 1 or not 0 < fraction <= .05 or not crashes:
        raise ValueError('Invalid staking configuration')
    rng = random.Random(42)
    balance = peak = 1.0
    drawdown = 0.0
    losing = longest = hits = 0
    equity = [balance]
    returns = []
    for crash in crashes:
        f = rng.uniform(0, fraction) if random_stake else fraction
        hit = crash >= target
        r = f * ((target-1) if hit else -1)
        returns.append(r)
        balance *= 1+r
        peak = max(peak, balance)
        drawdown = max(drawdown, 1-balance/peak)
        hits += hit
        losing = 0 if hit else losing + 1
        longest = max(longest, losing)
        equity.append(balance)
    sd = statistics.pstdev(returns)
    step = max(1, len(equity)//500)
    return {'name': name, 'cashout': target, 'fraction': fraction,
        'hit_rate': hits/len(crashes), 'mean_realized_multiplier': target*hits/len(crashes),
        'roi': balance-1, 'max_drawdown': drawdown, 'longest_losing_streak': longest,
        'ruin_probability': ruin_mc(returns, simulations), 'mc_sessions': simulations,
        'mc_horizon': len(crashes), 'ruin_threshold': .01,
        'sharpe': statistics.fmean(returns)/sd if sd else 0,
        'sharpe_convention': 'unannualized per round', 'equity': equity[::step] + [equity[-1]]}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('input', type=Path)
    parser.add_argument('--output', type=Path, default=Path('report.json'))
    parser.add_argument('--targets', default='1.5,2,3')
    parser.add_argument('--fractions', default='0.005,0.01,0.025')
    parser.add_argument('--variant', choices=['spribe','studio'], default='spribe')
    args = parser.parse_args()
    rounds, coverage = load_verified(args.input)
    if coverage['variant'] != args.variant:
        raise ValueError('Requested variant disagrees with the verified dataset')
    observed, model = walk_forward(rounds, .97 if args.variant=='spribe' else .96)
    results = [evaluate(observed,1.5,.01,'Flat 1.5x'), evaluate(observed,2,.01,'Flat 2x'), evaluate(observed,2,.01,'Random stake',True)]
    for target in map(float,args.targets.split(',')):
        for fraction in map(float,args.fractions.split(',')):
            results.append(evaluate(observed,target,fraction,f'Sweep {target}x / {fraction:.1%}'))
    sha = os.environ.get('AVIATOR_GIT_SHA') or subprocess.check_output(['git','rev-parse','HEAD'], text=True).strip()
    report = {'git_sha': sha, 'coverage': coverage, 'model': model, 'results': results,
              'config': {'targets':args.targets,'fractions':args.fractions,'variant':args.variant}}
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False))

if __name__ == '__main__':
    main()
