from unittest import TestCase
from cad_record import verified


class CadRecords(TestCase):
    def test_annotation(self):
        row = '{"view":"PLAN","xy":[8,289],"layer":"D_STEP"}'
        self.assertEqual(verified(row, 'annotation')['xy'], [8, 289])
        for value in ['NaN', '500', 'true', '-9']:
            with self.assertRaises(ValueError):
                verified(row.replace("289", value), "annotation")

    def test_dimension(self):
        row = '{"type":"ALIGNED","axis":1,"mm":2200}'
        self.assertEqual(verified(row, 'extent', axis=1, mm=2200)['mm'], 2200)
        for key in ['0', 'true', '1,"axis":1']:
            with self.assertRaises(ValueError):
                verified(row.replace(':1,', ':'+key+','), 'extent', axis=1, mm=2200)
        with self.assertRaises(ValueError):
            verified(row, 'extent', axis=1, mm=2199)

    def test_title(self):
        row = '{"id":"DEMO","sheet":"01/11","rev":"R00"}'
        self.assertEqual(verified(row, 'title', code='DEMO')['rev'], 'R00')
        for bad in [row.replace('R00','C1'),row.replace('DEMO','X'),row[:-1]+',"issue":true}']:
            with self.assertRaises(ValueError):
                verified(bad,'title',code='DEMO')
