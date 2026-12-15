"""Synthetic fixtures test software only; never represent acceptance data."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import numpy as np
from advanced import features, evaluate_advanced, fit_logistic, fit_boosted, calibrate, logits_for, predict
from backtest import Round, TARGETS

class AdvancedTests(unittest.TestCase):
    def test_feature_causality(self):
        a = features([1.2, 2, 4, 1.01, 100])
        b = features([1.2, 2, 4, 900, 1])
        np.testing.assert_array_equal(a[:4], b[:4])
        self.assertAlmostEqual(a[4, 0], np.log(1.01))
        self.assertEqual(a[4, 12], .05)

    def test_real_fit_predict_is_monotone_and_finite(self):
        rng = np.random.default_rng(10)
        crashes = np.maximum(1, .97/np.maximum(rng.random(2000), 1e-6))
        x = features(crashes)
        y = (crashes[:, None] >= np.array(TARGETS)).astype(float)
        base = np.array([.97/t for t in TARGETS])
        for fitter in (fit_logistic, fit_boosted):
            model = fitter(x[:1500], y[:1500], base)
            model['calibration'] = calibrate(logits_for(model, x[1500:1750]), y[1500:1750])
            p = predict(model, x[1750:])
            self.assertTrue(np.isfinite(p).all())
            self.assertTrue((np.diff(p, axis=1) <= 0).all())
            self.assertTrue(((p > 0) & (p < 1)).all())

    def test_gate_requires_independent_periods(self):
        result, artifact = evaluate_advanced([])
        self.assertFalse(result['enabled'])
        self.assertEqual(result['required'], 40000)
        self.assertIsNone(artifact)

    def test_final_holdout_cannot_change_fitted_weights(self):
        # Fast deterministic fitter isolates data-boundary correctness. The real
        # optimizers are tested separately above and on the full fixture below.
        base_time = datetime(2026, 1, 1, tzinfo=timezone.utc)
        rows = [Round(str(i), (base_time+timedelta(seconds=i)).isoformat(), 1.1 if i%2 else 2.1, 'test', str(i)) for i in range(40000)]
        def fake_fit(x, y, base):
            weights = np.zeros((14, 10));weights[0] = np.log(base/(1-base))
            return {'kind':'ridge-logistic','mean':x.mean(axis=0).tolist(),'scale':np.maximum(x.std(axis=0), .01).tolist(),'weights':weights.tolist()}
        with patch('advanced.fit_logistic', fake_fit), patch('advanced.fit_boosted', fake_fit):
            a, first = evaluate_advanced(rows)
            changed = rows[:35000]+[Round(r.id,r.timestamp,100,'test',r.round_no) for r in rows[35000:]]
            b, second = evaluate_advanced(changed)
        self.assertEqual(first['model'], second['model'])
        self.assertEqual(a['boundaries']['train_end_exclusive'],25000)
        self.assertEqual(a['boundaries']['selection_end_exclusive'],35000)
        self.assertEqual(a['selection_scores'], b['selection_scores'])
        self.assertNotEqual(a['candidate_brier'], b['candidate_brier'])

if __name__ == '__main__': unittest.main()
