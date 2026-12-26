"""Fictional layout predictions at the model boundary."""
import unittest
from layout_record import proposal


def row(i, label):
    return {'sheet': i, 'label': label}


class LayoutTest(unittest.TestCase):
    def setUp(self):
        self.example = [row(1, '1/- | 2 | A3'), row(2, '2/1,3/- | 4 | A3'),
                        row(3, '4/2 | 3 | A3'), row(4, 'END')]

    def test_stage_is_not_the_step_number(self):
        result = proposal(self.example)
        self.assertFalse(result['may_issue'])
        self.assertEqual(result['sheets'][1]['pairs'], [(2, 1), (3, None)])
        self.assertEqual(result['sheets'][-1]['viewport_records'], 3)

    def test_end_required_and_terminal(self):
        for invalid in ([], self.example[-1:], self.example[:-1], self.example + [row(5, 'END')]):
            with self.assertRaises(ValueError):
                proposal(invalid)

    def test_invalid_or_ambiguous_layout(self):
        for text in ('4/1 | 2 | A3', '4/3 | 2 | A3', '5/2 | 2 | A3', '4/2 | 0 | A3',
                     '4/- | 3 | A4', '4/2 | 3 | A3\n', '4/02 | 3 | A3', '', None):
            self.example[2]['label'] = text
            with self.assertRaises(ValueError):
                proposal(self.example)

    def test_unreliable_sheet_numbers(self):
        for i in (True, 0, '1', 2):
            self.example[0]['sheet'] = i
            with self.assertRaises(ValueError):
                proposal(self.example)

    def test_checked_case_totals(self):
        self.assertEqual(len(proposal(self.example, steps=4, stages=2)['sheets']), 3)
        for totals in ({'steps': 5}, {'stages': 3}, {'stages': True}, {'steps': 0}):
            with self.assertRaises(ValueError):
                proposal(self.example, **totals)
