"""Optional isolated check. Run with uv run --with "fakeredis[lua]" backend/tests/credit.py."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import fakeredis

source = (Path(__file__).parents[1] / 'resolution.js').read_text(encoding='utf-8')
script = source.split('const creditScript = ' + chr(96), 1)[1].split(chr(96), 1)[0]
db = fakeredis.FakeRedis(decode_responses=True)
keys = ['resolution','user','bond','tracking','intent','callers']
db.set('bond', json.dumps(dict(escrow_id=4,bond_lost=2,intent_active=True)))
db.set('intent','pending')
def claim(_):
    return db.eval(script,len(keys),*keys,json.dumps(dict(escrow_id=4,resolved_at=1000)),'{}')
with ThreadPoolExecutor(4) as workers:
    assert sum(workers.map(claim,range(12))) == 1
assert json.loads(db.get('user'))['successful_resolutions'] == 1
assert json.loads(db.get('bond'))['bond_lost'] == 1
assert not db.exists('intent')
assert db.ttl('resolution') == -1
print('12 concurrent reports, one credit and one bond release')
