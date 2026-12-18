import json,tempfile,unittest
from pathlib import Path
from platform_core import init,student_view,submit,review
ROOT=Path(__file__).resolve().parents[1]

class NetworkCatalogTests(unittest.TestCase):
    def test_catalog_and_empty_types_visible(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'network.db'
            init(path,ROOT/'demo_questions.json',ROOT/'taxonomy_networks_2027.json')
            topics=student_view(path,'student-a')['topics']
            network=[t for t in topics if t['title'].startswith('2.1 ·')]
            self.assertEqual(len(network),10)
            self.assertEqual(sum(t['total_types'] for t in network),61)
            self.assertEqual(sum(k['state']=='no_questions' for t in network for k in t['types']),60)
            self.assertEqual(network[0]['types'][0]['state'],'not_assessed')
            a=submit(path,'student-a','demo-n1','LAN is local; WAN covers a wider geographical area.')
            review(path,a,2,'Good')
            network=[t for t in student_view(path,'student-a')['topics'] if t['title'].startswith('2.1 ·')]
            self.assertEqual(network[0]['covered_types'],1)
            self.assertEqual(network[0]['target_met_types'],0)
            self.assertEqual(network[0]['types'][0]['state'],'more_evidence')
            self.assertEqual(sum(t['covered_types'] for t in network[1:]),0)
    def test_source_and_stable_ids(self):
        data=json.loads((ROOT/'taxonomy_networks_2027.json').read_text())
        ids=[k['id'] for t in data['topics'] for k in t['types']]
        self.assertEqual(len(ids),len(set(ids)))
        self.assertEqual(data['catalog_meta']['source_pages'],[16,17])
