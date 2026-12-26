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

    def test_registration_with_target_and_twist(self):
        args = dict(paper=[400,300],window=[10,20,200,140],model_center=[300,0],
                    view_height=1400,title=[210,20,100,75],target=[7,10])
        points = inspect_window(**args, twist_deg=-90, anchors=[[7,310],[-693,1310]])
        self.assertEqual(points['paper_points'], [[110,90],[210,160]])
        with self.assertRaises(ValueError):
            inspect_window(**args, twist_deg=90, anchors=[[708,10]])
        for value in (True, float('nan')):
            with self.assertRaises(ValueError):
                inspect_window(**args, twist_deg=value, anchors=[[7,10]])

    def test_dxf_top_view(self):
        try:
            import ezdxf
        except ImportError:
            self.skipTest('Install ezdxf to cross-check top views')
        layout = ezdxf.new().layout()
        for angle in [-145, 0, 30, 90, 211]:
            vp = layout.add_viewport(center=(110,90),size=(200,140),
                                     view_center_point=(300,0),view_height=1400)
            vp.dxf.view_target_point = (7,10,0)
            vp.dxf.view_twist_angle = angle
            anchors = [[100,20],[-4,36],[17,80]]
            result = inspect_window(paper=[400,300],window=[10,20,200,140],
                                    model_center=[300,0],view_height=1400,title=[210,20,100,75],
                                    target=[7,10],twist_deg=angle,anchors=anchors)
            matrix = vp.get_transformation_matrix()
            for xy, point in zip(anchors,result['paper_points']):
                expected = matrix.transform((*xy, 0))
                self.assertAlmostEqual(point[0],expected.x)
                self.assertAlmostEqual(point[1],expected.y)
