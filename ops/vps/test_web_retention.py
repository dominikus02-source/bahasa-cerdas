import datetime as dt
import unittest
from web_retention import candidates, layers, UTC, WEB

class Retention(unittest.TestCase):
    def test_snapshot_boundary(self):
        now = dt.datetime(2026,12,24,12,tzinfo=UTC)
        def ref(hours):
            return WEB+(now-dt.timedelta(hours=hours)).strftime(':prev-%Y%m%dT%H%M%SZ')
        def plan(items,used=()):
            return set(dict(candidates(items,used,now)))
        rows=[(i,ref(i)+'-live') for i in range(12)]
        self.assertFalse(plan(rows))
        self.assertFalse(plan(rows+[(12,ref(72))]))
        self.assertFalse(plan(rows+[(12,ref(200)),(12,ref(2))]))
        self.assertFalse(plan(rows+[(12,ref(75))],[12]))
        for tag in ['stable-1','manual','rescue-1','local','prev-unknown']:
            self.assertFalse(plan(rows+[(12,ref(90)),(12,WEB+':'+tag)]))
        old=[(i,ref(i+100)+'-live') for i in range(9)]
        self.assertEqual(plan(old+[(0,ref(95))]),{7,8})
        self.assertEqual(plan(rows+old[7:]+[(12,ref(90))]),{12})

    def test_chain(self):
        items=[dict(ID=str(i)*25,Parents=[str(i+1)*25],Description=d,Shared=False,Reclaimable=True)
               for i,d in enumerate(['web-build-fingerprint=x','npx prisma generate','[builder 5/7] COPY . .','npm ci'])]
        self.assertEqual(list(layers(items)),[r['ID'] for r in items[:3]])
        items[1]['Shared']=True
        self.assertEqual(list(layers(items)),[items[0]['ID']])
        items[0]['Reclaimable']=False
        self.assertEqual(list(layers(items)),[])

if __name__=='__main__':
    unittest.main()
