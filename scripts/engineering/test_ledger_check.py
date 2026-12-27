from unittest import TestCase
from ledger_check import signed_properties, printed_difference


class Ledger(TestCase):
    def test_reject_missing_and_duplicate(self):
        row = ('A', 3, [1,2,3], 0, None)
        for rows in ([], [row,row], [('A',3,[1,2,3],1,None)],
                     [('A',1,[1,2,3],1,[2,3,4])], [('A',True,[1,2,3],0,None)]):
            with self.assertRaises(ValueError):
                signed_properties(rows, ['A'])

    def test_distinct_centres(self):
        result = signed_properties([('A',4,[3,1,0],1,[0,1,0])], ['A'])
        self.assertEqual(result['centroid'], [4,1,0])
        self.assertFalse(result['may_issue'])

    def test_precision(self):
        self.assertEqual(printed_difference([1,1],2,2)['status'], 'exact')
        self.assertEqual(printed_difference([1,1],2.01,2)['status'], 'within rounding interval')
        self.assertEqual(printed_difference([1,1],2.02,2)['status'], 'outside interval')
        with self.assertRaises(ValueError):
            printed_difference([1.001],1,2)
