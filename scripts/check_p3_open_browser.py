"""Synthetic G12 cohorts only. Use the local Auth and Firestore emulators."""
import json
import os
import re
from pathlib import Path
import sys

from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import check_weekly_browser as ui

PRIVATE = 'PRIVATE OPEN RESPONSE sentinel pseudocode'
COLLECTION = '/p3OpenWork'


def rules(doc, t, s, peer, junior):
    path = COLLECTION + '/' + doc['name'].split('/')[-1]
    for actor in (s, peer, junior):
        ui.request(ui.DOCS+path, actor['token'], status=403)
        ui.request(ui.DOCS+COLLECTION, actor['token'], status=403)
    ui.request(ui.DOCS+path, s['token'], method='DELETE', status=403)
    fields = dict(doc['fields'])
    del fields['received']

    def attempt(actor, target, values, status=403):
        write = {'update': {'name':target,'fields':values},
                 'updateTransforms':[{'fieldPath':'received','setToServerValue':'REQUEST_TIME'}]}
        ui.request(ui.DOCS+':commit', actor['token'], {'writes':[write]}, 'POST', status)

    for actor in (peer, junior, t):
        attempt(actor, doc['name'], fields)
    attempt(s, doc['name'], dict(fields, phase={'stringValue':'open'}))
    attempt(s, doc['name'], dict(fields, seconds={'integerValue':'0'},before={'integerValue':'0'}))
    attempt(s, doc['name'], dict(fields, phase={'stringValue':'viewedFirst'}))
    assert doc == ui.request(ui.DOCS+path, t['token'])
    for actor in (s, junior, t):
        visit = 'a'*24
        task = fields['task']['stringValue']
        target = doc['name'].rsplit('/',1)[0]+'/'+actor['uid']+'_'+task+'_'+visit
        candidate = dict(fields, visit={'stringValue':visit})
        if actor != s:
            attempt(actor, target, candidate)
            continue
        for extras in [{'text':{'stringValue':PRIVATE}}, {'phase':{'stringValue':'answer'}},
                       {'before':{'integerValue':'-1'}}, {'seconds':{'integerValue':'14401'}},
                       {'before':{'integerValue':'14400'}}, {'seconds':{'doubleValue':1.5}}]:
            attempt(actor,target,dict(candidate,**extras))
        for bad in ('unknown','d15-78_1'):
            attempt(actor,target.replace(task,bad),dict(candidate,task={'stringValue':bad}))
        attempt(actor,target.replace(visit,'private'),dict(candidate,visit={'stringValue':'private'}))
    print('G11, cross-account changes, extra fields, invalid times, reversals, deletes and student reads denied.')


def scenario(base, new_page):
    pack = Path(os.environ['P3_ROUND_PACK']).resolve()
    items = json.loads(pack.read_text())['items']
    keys = [i['key'] for i in items if i['key'][0]=='d' and not i['inputs'] and i['visual'] not in ('rpn','truth')]
    assert len(keys)==27
    t = ui.account('CS-7733AEFE','g11','teacher')
    s = ui.account('CS-8833AEFE','g12')
    peer = ui.account('CS-9933AEFE','g12')
    junior = ui.account('CS-6633AEFE','g11')
    ui.fixture('/paperPacks/ch1-week-01-original/internal/access', {'roles':{'mapValue':{'fields':{
        t['uid']:{'stringValue':'teacher'}, junior['uid']:{'stringValue':'student'}}}}})
    teacher = new_page(1200)
    teacher.goto(base+'/teacher.html#p3-round-teacher')
    teacher.fill('#teacher-code',t['code'])
    teacher.fill('#teacher-password',t['password'])
    teacher.click('#teacher-login')
    desk=teacher.locator('#p3-round-teacher')
    expect(desk.locator('.p3-status')).to_contain_text('0 published')
    assert teacher.evaluate("P3Open.tasks")==keys
    assert teacher.evaluate("Object.keys(P3OpenView.labels)")==keys
    desk.locator('input[type=file]').set_input_files(pack)
    expect(desk.locator('.p3-status')).to_contain_text('360 verified')
    ui.click(desk,'Include visible')
    ui.click(desk,'Publish selection to G12')
    expect(desk.locator('.p3-status')).to_contain_text('G12 now has 360')
    path='/g12Weeks/library/drafts/'+s['uid']
    ui.fixture(path,{'sentinel':{'stringValue':'unchanged'}})
    draft=ui.request(ui.DOCS+path,'owner')
    student=new_page(390)
    ui.sign_in(student,base,s,route='homework')
    student.goto(base+'/#g12-flashcards')
    tile=student.locator('.p3-tile')
    modal=student.locator('dialog.p3-sheet[open]')
    field=modal.get_by_label('Your answer',exact=True)

    def open_task(key,paired=False):
        ui.click(tile,'Choose round')
        expect(modal).to_contain_text('For open responses')
        modal.get_by_label('Practice problem').select_option(key)
        ui.click(modal,'With cards' if paired else 'Practice only')
        if paired:
            for _ in range(4):
                ui.click(modal,'Show answer')
                ui.click(modal,'Got it')
        expect(modal.locator('.p3-open-notice')).to_contain_text('Your text stays private')
        expect(field).to_be_visible()
        assert modal.evaluate('m=>m.scrollWidth<=m.clientWidth+1')

    def finish():
        ui.click(modal,'Close')
        student.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.includes(':p3open:'))")

    def documents():
        docs=ui.request(ui.DOCS+COLLECTION,t['token']).get('documents',[])
        for doc in docs:
            assert set(doc['fields'])=={'task','visit','seconds','before','phase','received'}
            assert PRIVATE not in str(doc)
        return docs

    def by_task(task):
        return [doc for doc in documents() if doc['fields']['task']['stringValue']==task]

    def compare():
        ui.click(modal,'Compare with model answer')
        expect(modal.locator('.solution')).to_be_visible()

    open_task(keys[0])
    field.fill('   \n')
    finish()
    assert by_task(keys[0])[0]['fields']['phase']['stringValue']=='open'
    open_task(keys[1])
    field.fill(PRIVATE)
    field.fill('')
    finish()
    assert by_task(keys[1])[0]['fields']['phase']['stringValue']=='wrote'
    open_task(keys[2],True)
    field.fill(PRIVATE)
    student.wait_for_timeout(1250)
    compare()
    student.wait_for_timeout(1100)
    ui.click(modal,'I checked my work')
    expect(modal).to_contain_text('Round complete')
    ui.click(modal,'Finish')
    student.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.includes(':p3open:'))")
    doc=by_task(keys[2])[0]
    f=doc['fields']
    assert f['phase']['stringValue']=='wroteFirst'
    assert int(f['seconds']['integerValue'])>int(f['before']['integerValue'])>=1, f
    open_task(keys[3])
    compare()
    field.fill(PRIVATE)
    finish()
    assert by_task(keys[3])[0]['fields']['phase']['stringValue']=='viewedFirst'
    open_task(keys[4])
    compare()
    finish()
    assert by_task(keys[4])[0]['fields']['phase']['stringValue']=='viewed'
    open_task(keys[1])
    field.fill(PRIVATE)
    finish()
    assert len(by_task(keys[1]))==2
    print('Five observed states, whitespace, erased input, paired code, standalone practice and repeat visits verified.')
    rules(doc,t,s,peer,junior)

    def offline(route):
        if '/p3OpenWork/' in (route.request.post_data or ''):
            route.abort()
        else:
            route.fallback()

    pattern='**/documents:commit'
    student.route(pattern,offline)
    open_task(keys[5])
    field.fill(PRIVATE)
    compare()
    expect(modal.locator('.p3-open-sync')).to_contain_text('pending')
    student.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    assert not by_task(keys[5])
    queue=student.evaluate("()=>JSON.parse(sessionStorage[Object.keys(sessionStorage).find(k=>k.includes(':p3open:'))])")
    assert len(queue)==1 and queue[0]['phase']=='wroteFirst' and PRIVATE not in str(queue)
    student.unroute(pattern,offline)
    student.reload()
    expect(tile).to_be_visible()
    student.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.includes(':p3open:'))")
    assert len(by_task(keys[5]))==1
    assert by_task(keys[5])[0]['fields']['phase']['stringValue']=='wroteFirst'
    assert PRIVATE not in str(ui.request(ui.DOCS+'/progress/'+s['uid'],'owner'))
    assert ui.request(ui.DOCS+path,'owner')==draft
    assert not ui.request(ui.DOCS+'/p3RoundChecks',t['token']).get('documents')
    print('Offline input and reveal coalesced into one summary after a same-tab reload. No text, paired check or draft edit.')

    panel=teacher.locator('#p3-insights')
    panel.locator('summary').first.click()
    tab=panel.locator('[data-mode=open]')
    tab.click()
    expect(panel.locator('.ev-open canvas')).to_have_attribute('aria-label',re.compile('打开 6 题次，有输入 4 题次，展开答案 4 题次'))
    expect(panel.locator('.ev-open-detail tbody tr')).to_have_count(2)
    for width in [320,390,1200]:
        teacher.set_viewport_size(dict(width=width,height=880))
        assert panel.evaluate('p=>p.scrollWidth<=p.clientWidth+1'),width
    panel.get_by_label('学生账号',exact=True).select_option(s['code'])
    rows=panel.locator('.ev-open-detail tbody tr')
    expect(rows).to_have_count(27)
    for index,label in enumerate(['仅打开','写过，未看','先写后看','先看后写','只看答案','先写后看','暂无记录']):
        expect(rows.nth(index)).to_contain_text(label)
    assert rows.nth(1).locator('td').nth(1).inner_text()=='2'
    panel.get_by_label('开放题题目').select_option(keys[2])
    expect(rows).to_have_count(1)
    ui.click(panel,'English')
    expect(panel.get_by_label('Open problem')).to_have_value(keys[2])
    expect(panel.get_by_label('Student account')).to_have_value(s['code'])
    with teacher.expect_download() as image:
        ui.click(panel,'Download PNG')
    png=image.value.path().read_bytes()
    assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20],'big')==2400
    if os.environ.get('P3_TEST_IMAGES'):
        folder=Path(os.environ['P3_TEST_IMAGES'])
        (folder/'chart.png').write_bytes(png)
        panel.locator('.ev-open').screenshot(path=str(folder/'panel.png'))
    with teacher.expect_download() as table:
        ui.click(panel,'Export CSV')
    csv=table.value.path().read_text('utf-8-sig')
    assert len(csv.splitlines())==2 and 'Pet constructor' in csv
    assert not any(value in csv for value in [PRIVATE,'CS-',s['uid'],s['code'],peer['code'],'visit'])
    reports='**/documents/p3OpenWork?*'
    teacher.route(reports,lambda route:route.abort())
    ui.click(panel,'Refresh')
    expect(panel.locator('.ev-open-host .ev-message')).to_contain_text('No totals')
    expect(panel.locator('canvas')).to_have_count(0)
    panel.locator('[data-mode=week]').click()
    expect(panel.locator('.ev-summary')).to_be_visible()
    teacher.unroute(reports)
    tab.click()
    expect(panel.get_by_label('Student account')).to_have_value(s['code'])
    teacher.click('#sign-out')
    expect(panel.locator('.ev-open')).to_have_count(0)
    print('Distinct counts, private roster, 27 detail rows, aggregate PNG/CSV, filters, failed-read isolation and sign-out verified.')


if __name__=='__main__':
    ui.main(scenario)
