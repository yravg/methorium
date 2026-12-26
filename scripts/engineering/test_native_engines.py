import unittest
from native_frame import joint, section, outline
from mass_properties import properties
from reference_pair import select_revision


class NativeTests(unittest.TestCase):
    def test_revision_collision(self):
        with self.assertRaises(ValueError):
            select_revision({'a': '0'*64, 'b': '1'*64})
        self.assertEqual(select_revision({'a': '0'*64, 'b': '1'*64}, 'b'), 'b')

    def test_signed_centimetres(self):
        line = 'JOINT TEST ' + ''.join(f'{v:7.3f}' for v in [1, -2, 3, 50, -25, -12])
        self.assertEqual(joint(line), ('TEST', [1.5, -2.25, 2.88]))
        with self.assertRaises(ValueError):
            joint(line[:34] + 'x' + line[35:])

    def test_tube(self):
        self.assertEqual(section('GRUP ABC         50.000 2.000'), ('ABC', 0.5, 0.02))
        self.assertEqual(len(outline((0, 0), (1, 0), 0.5)), 4)
        self.assertEqual(len(outline((0, 0), (0, 0), 0.5)), 24)
        with self.assertRaises(ValueError):
            section('GRUP ABC         10.000 6.000')

    def test_balance(self):
        rows = [dict(row=i, gross=i, xyz=[i, 1, 0], label='BOTH') for i in [1, 2]]
        self.assertEqual(properties(rows, 'lift', 1, [1, 2])['display'],
                         ['3.0', '1.67', '1.00', '0.00'])
        self.assertEqual(properties(rows, 'lift', -1, [1, 2])['display'][1], '-1.67')
        for change in [dict(gross=-1), dict(xyz=[1, None, 0]), dict(row=2),
                       dict(label='HOLD'), dict(gross='NaN')]:
            with self.assertRaises(ValueError):
                properties([{**rows[0], **change}, rows[1]], 'lift', 1, [1, 2])

    def test_strict_metric_deck(self):
        from native_frame import read_frame
        cards = ['OPTIONS      MN', 'JOINT J001   1.000  2.000  3.000',
                 'JOINT J002   4.000  5.000  6.000', 'MEMBER J001J002 ABC',
                 'GRUP ABC         50.000 2.000', 'MEMBER OFFSETS']
        data = read_frame('\n'.join(cards))
        self.assertFalse(data['may_issue'])
        self.assertEqual(data['omitted_offsets'], 1)
        self.assertEqual(data['diameters'], {'ABC': 0.5})
        for invalid in [cards[1:], cards[:2]+cards[3:], cards+[cards[1]]]:
            with self.assertRaises(ValueError):
                read_frame('\n'.join(invalid))
        self.assertEqual(read_frame('\n'.join(cards+['GRUP ABC         60.000 2.000']))['diameters'], {})
