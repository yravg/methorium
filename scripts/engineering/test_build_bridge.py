import json
import subprocess
import sys
from pathlib import Path
from unittest import TestCase


class BridgeTest(TestCase):
    def test_stdio(self):
        bridge = Path(__file__).resolve().parents[2]/"cad-swarm-player/bridge/freefall_cad_mcp.py"
        p = dict(hinge=dict(pivot=[0,0,0],axis="Z",stop=90),id="tube", shape="tube", a=[0,0,0], b=[0,1,0], diameter=1)
        queries = [
            ("build",dict(parts=[p])), ("build",dict(parts=[p,p])),
            ("balance",dict(links=[[[0,0,0],[0,0,1]]], centroid=[0,0,0], weight=1, tensions=[1])),
            ("viewport",dict(paper=[400,300],window=[0,0,100,100],model_center=[0,0],
                             view_height=200,anchors=[[21,30]],target=[11,30],twist_deg=90,title=[320,0,80,50]))]
        queries += [("build",dict(source_parts=[p],parts=[item])) for item in
                    (p,dict(p,id="other"),dict(p,b=[0,2,0]),dict(p,diameter=2),
                     dict(id="0 0 0",shape="tube",length=42,diameter=1))]
        data = "".join(json.dumps(dict(jsonrpc="2.0",id=i,method="tools/call",
                                       params=dict(name="methorium_"+key, arguments=args)))+"\n"
                       for i,(key,args) in enumerate(queries,1))
        proc = subprocess.run([sys.executable,str(bridge),"--port","7890","mcp","--no-backend"],
                              input=data,text=True,capture_output=True,timeout=10,check=True)
        results = [json.loads(x)["result"] for x in proc.stdout.splitlines()]
        self.assertEqual([x["isError"] for x in results], [False,True,False,False,False,True,True,True,True])
        a,b,c,checked = [json.loads(x["content"][0]["text"]) for x in results if not x["isError"]]
        self.assertTrue(checked["source_matched"])
        self.assertNotIn("source_matched", a)
        self.assertEqual(a["parts"],[p])
        self.assertEqual(b["force"],[0,0,0])
        self.assertEqual(c["paper_points"],[[50,55]])
        self.assertFalse(any(x["may_issue"] for x in (a,b,c)))
