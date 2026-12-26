import unittest
from raster_cad import calibrated,plate


class Raster(unittest.TestCase):
    def test_scale(self):
        for s in [0,float('nan'),-1]:
            with self.assertRaises(ValueError):
                calibrated(s)

    def test_plate(self):
        try:
            import cv2
            import numpy as np
        except ImportError:
            self.skipTest("OpenCV required")
        m=np.zeros((151,201),np.uint8)
        m[10:141,10:191]=255
        cv2.circle(m,(50,60),20,0,-1)
        r=plate(m,5)
        self.assertEqual(r['bounds'],[2,2,38,28])
        self.assertEqual(r['holes'][0][:2],[10,18])
        self.assertAlmostEqual(r['holes'][0][2],4,delta=.2)
        m[20:40,130:150]=0
        with self.assertRaises(ValueError):
            plate(m,5)
