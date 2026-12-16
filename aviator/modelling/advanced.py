"""Frozen residual candidates with independent calibration/selection/final periods.

These are falsifiable alternatives, not an assertion that independent crash rounds
are predictable. Uniform inputs should leave the deploy gate closed.
"""
from __future__ import annotations
import numpy as np
from backtest import TARGETS, posterior

MIN_TRAIN, BLOCK = 25_000, 5_000
WINDOWS = (8, 32, 128)
FEATURE_VERSION = 'lagged-log-survival-v1'


def features(crashes):
    values = np.asarray(crashes, dtype=float)
    log = np.log(np.minimum(values, 1000))
    result = np.zeros((len(values), 13))
    streak = 0
    for i in range(len(values)):
        for lag in range(1, 4):
            result[i, lag-1] = log[i-lag] if i >= lag else 0
        for j, window in enumerate(WINDOWS):
            previous = log[max(0, i-window):i]
            raw = values[max(0, i-window):i]
            result[i, 3+j*3:6+j*3] = (previous.mean(), previous.std(), (raw >= 2).mean()) if len(previous) else (0, 0, 0)
        result[i, 12] = min(streak, 20)/20
        streak = streak+1 if values[i] < 1.5 else 0
    return result


def sigmoid(logits):
    return 1/(1+np.exp(-np.clip(logits, -25, 25)))


def monotone(probabilities):
    return np.minimum.accumulate(np.clip(probabilities, 1e-7, 1-1e-7), axis=1)


def fit_logistic(x, y, base):
    mean, scale = x.mean(axis=0), np.maximum(x.std(axis=0), .01)
    design = np.column_stack([np.ones(len(x)), (x-mean)/scale])
    weights = np.zeros((design.shape[1], len(TARGETS)))
    weights[0] = np.log(base/(1-base))
    for _ in range(220):
        grad = design.T @ (sigmoid(design @ weights)-y)/len(x)
        grad[1:] += .02*weights[1:]
        weights -= .12*grad
    return {'kind': 'ridge-logistic', 'mean': mean.tolist(), 'scale': scale.tolist(), 'weights': weights.tolist()}


def fit_boosted(x, y, base):
    """Multi-output logistic gradient boosting of shallow, regularized stumps."""
    logits = np.tile(np.log(base/(1-base)), (len(x), 1))
    cuts = [np.unique(np.quantile(x[:, j], [.2, .4, .6, .8])) for j in range(x.shape[1])]
    stumps = []
    for iteration in range(40):
        residual = y-sigmoid(logits)
        best = None
        # Deterministic feature subsampling; strong shrinkage and >=500 per leaf.
        for feature in range(iteration % 3, x.shape[1], 3):
            for threshold in cuts[feature]:
                mask = x[:, feature] <= threshold
                count = int(mask.sum())
                if min(count, len(x)-count) < 500:
                    continue
                left_sum = residual[mask].sum(axis=0)
                right_sum = residual[~mask].sum(axis=0)
                gain = (left_sum**2/(count+1000) + right_sum**2/(len(x)-count+1000)).sum()
                if best is None or gain > best[0]:
                    best = (gain, feature, float(threshold), .25*left_sum/(count+1000), .25*right_sum/(len(x)-count+1000))
        if best is None:
            break
        _, feature, threshold, left, right = best
        logits += np.where((x[:, feature] <= threshold)[:, None], left, right)
        stumps.append({'feature': feature, 'threshold': threshold, 'left': left.tolist(), 'right': right.tolist()})
    return {'kind': 'boosted-stumps', 'base_logits': np.log(base/(1-base)).tolist(), 'stumps': stumps}


def logits_for(model, x):
    if model['kind'] == 'ridge-logistic':
        design = np.column_stack([np.ones(len(x)), (x-model['mean'])/model['scale']])
        return design @ np.asarray(model['weights'])
    logits = np.tile(model['base_logits'], (len(x), 1))
    for stump in model['stumps']:
        logits += np.where((x[:, stump['feature']] <= stump['threshold'])[:, None], stump['left'], stump['right'])
    return logits


def calibrate(logits, observed):
    slope, intercept = np.ones(len(TARGETS)), np.zeros(len(TARGETS))
    for _ in range(180):
        error = sigmoid(logits*slope+intercept)-observed
        slope -= .05*((error*logits).mean(axis=0)+.05*(slope-1))
        intercept -= .05*(error.mean(axis=0)+.05*intercept)
        slope = np.clip(slope, .25, 4)
    return {'slope': slope.tolist(), 'intercept': intercept.tolist()}


def predict(model, x):
    logits = logits_for(model, x)
    c = model['calibration']
    return monotone(sigmoid(logits*np.asarray(c['slope'])+np.asarray(c['intercept'])))


def evaluate_advanced(rounds, retention=.97):
    size = len(rounds)
    if size < MIN_TRAIN+3*BLOCK:
        return {'enabled': False, 'reason': 'PROVISIONAL: advanced calibration + selection + final holdout require 40,000 verified rounds', 'required': 40000, 'available': size}, None
    # All boundaries refer to strict timestamps, checked by pipeline before fitting.
    crashes = np.array([r.crash for r in rounds])
    train_end, calibration_end, selection_end = size-3*BLOCK, size-2*BLOCK, size-BLOCK
    x = features(crashes)
    y = (crashes[:, None] >= np.asarray(TARGETS)).astype(float)
    base = np.array(posterior(crashes[:train_end].tolist(), retention))
    fitted = []
    for fitter in (fit_logistic, fit_boosted):
        model = fitter(x[:train_end], y[:train_end], base)
        model['calibration'] = calibrate(logits_for(model, x[train_end:calibration_end]), y[train_end:calibration_end])
        selection_score = float(((predict(model, x[calibration_end:selection_end])-y[calibration_end:selection_end])**2).mean())
        fitted.append((selection_score, model))
    _, selected = min(fitted, key=lambda pair: pair[0])
    predictions = predict(selected, x[selection_end:])
    candidate_loss = ((predictions-y[selection_end:])**2).mean(axis=1)
    # Compare against a Tier 0 posterior using ALL information available before
    # the final holdout, not a deliberately stale training-only baseline.
    final_baseline = np.array(posterior(crashes[:selection_end].tolist(), retention))
    baseline_loss = ((final_baseline-y[selection_end:])**2).mean(axis=1)
    improvement = baseline_loss-candidate_loss
    block_means = improvement.reshape(-1, 50).mean(axis=1)
    lower = float(improvement.mean()-1.96*block_means.std(ddof=1)/np.sqrt(len(block_means)))
    # Fail closed under a conservative minimum practical improvement + uncertainty.
    enabled = lower > .001
    boundaries = {'train_end_exclusive': train_end, 'calibration_end_exclusive': calibration_end, 'selection_end_exclusive': selection_end, 'final_end_exclusive': size}
    summary = {'enabled': enabled, 'reason': 'Independent holdout improvement cleared the gate' if enabled else 'PROVISIONAL: independent holdout did not clear Brier improvement + uncertainty gate',
               'selected': selected['kind'], 'candidate_brier': float(candidate_loss.mean()), 'baseline_brier': float(baseline_loss.mean()),
               'improvement_lower_95': lower, 'minimum_improvement': .001, 'verified_rounds': train_end, 'oos_rounds': BLOCK,
               'selection_scores': {m['kind']: score for score, m in fitted}, 'boundaries': boundaries}
    artifact = {'version': 1, 'feature_version': FEATURE_VERSION, 'targets': list(TARGETS), 'model': selected,
                'evaluation': summary, 'trained_through': rounds[train_end-1].timestamp, 'evaluated_through': rounds[-1].timestamp,
                'history_length': 128, 'retention': retention, 'enabled': enabled}
    return summary, artifact
