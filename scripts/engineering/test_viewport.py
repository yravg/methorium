import unittest
from viewport import inspect_window


class Viewport(unittest.TestCase):
    def test_registration(self):
        args = dict(paper=[400,300],window=[10,20,200,140],model_center=[300,0],
                    view_height=1400,anchors=[[300,0],[1300,700]],title=[210,20,100,75])
        self.assertEqual(inspect_window(**args)['paper_points'], [[110,90],[210,160]])
        for change in [dict(window=[11,20,200,140]),dict(view_height=0),dict(anchors=[]),
                       dict(anchors=[[1301,0]]),dict(model_center=[float("inf"),0])]:
            with self.assertRaises(ValueError):
                inspect_window(**{**args,**change})
