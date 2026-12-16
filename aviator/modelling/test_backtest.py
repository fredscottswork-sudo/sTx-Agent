import unittest
from backtest import splits, posterior, brier, Round, walk_forward, evaluate
class BacktestTests(unittest.TestCase):
    def test_rejects_insufficient_history(self):
        with self.assertRaises(ValueError): list(splits(29999))
        with self.assertRaises(ValueError): list(splits(30000,24999,5000))
    def test_splits_never_leak(self):
        for train,test in splits(40000):
            self.assertLess(max(train),min(test))
            self.assertGreaterEqual(len(test),5000)
    def test_baseline(self):
        self.assertAlmostEqual(posterior([])[4],.485)
    def test_brier(self):
        self.assertEqual(brier([[1]*10],[100]),0)
    def test_invalid_brier(self):
        with self.assertRaises(ValueError): brier([],[])
    def test_walk_forward_future_does_not_change_training(self):
        # Synthetic data is unit-test-only, never stored in a live ledger.
        rows=[Round(str(i),'2026-01-01T00:00:00Z',2,'test',str(i)) for i in range(30000)]
        observed,meta=walk_forward(rows)
        self.assertEqual(len(observed),5000)
        self.assertFalse(meta['enabled'])
        self.assertEqual(meta['folds'][0]['train_end_exclusive'],25000)
    def test_losing_baseline_is_not_hidden(self):
        result=evaluate([1]*10,2,.01,'Flat 2x',simulations=100)
        self.assertLess(result['roi'],0)
        self.assertEqual(result['longest_losing_streak'],10)
        self.assertEqual(result['hit_rate'],0)
if __name__=='__main__': unittest.main()
