from revision_profile import review_profile, select_source
from unittest import TestCase


class RevisionProfileTest(TestCase):
    def setUp(self):
        self.rows = [dict(number="demo", revision="R"+str(i), date="2025-01-0"+str(i),
                          digest=str(i), withdrawn=False) for i in (1, 2, 3)]

    def test_historical_cutoff(self):
        self.assertEqual(select_source(self.rows, 'demo', '2025-01-02')['revision'], 'R2')
        self.assertEqual(select_source(self.rows, 'demo', '2025-01-02', 'R1')['revision'], 'R1')
        with self.assertRaises(ValueError):
            select_source(self.rows, 'demo', '2025-01-02', 'R3')

    def test_withdrawn_or_wrong_id(self):
        self.rows[0]['withdrawn'] = True
        for number in ['demo', 'other']:
            with self.assertRaises(ValueError):
                select_source(self.rows, number, '2025-01-01')

    def test_differing_replicas(self):
        self.rows.append(self.rows[0].copy())
        self.assertEqual(select_source(self.rows, 'demo', '2025-01-01')['revision'], 'R1')
        self.rows[-1]['digest'] = 'changed'
        with self.assertRaises(ValueError):
            select_source(self.rows, 'demo', '2025-01-01')

    def test_route(self):
        for title, name, count in [('jacket removal, wet tow and installation sequence','REUSE',8),
                                   ('jacket lifting and upending sequence','DIRECT',11)]:
            self.assertEqual(review_profile(title, dict(family=name,pages=count),
                                            paper=(1191,842)), (name,count))
            for pages, paper in [(19-count,(1191,842)),(count,(1190,841))]:
                with self.assertRaises(ValueError):
                    review_profile(title, dict(family=name,pages=pages), paper=paper)
        with self.assertRaises(ValueError):
            review_profile('unknown', dict(family='REUSE',pages=8))
