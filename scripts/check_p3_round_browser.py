"""Class build + synthetic Firebase users. Pass P3_ROUND_PACK locally, never upload it."""
import json
import os
import re
from pathlib import Path
import sys

from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import check_weekly_browser as ui

PATH = '/g12Weeks/library/collections/round1'


def scenario(base, new_page):
    pack = Path(os.environ['P3_ROUND_PACK']).resolve()
    bank = json.loads(pack.read_text('utf-8'))['items']
    assert len(bank) == 360
    t = ui.account('CS-3399AEFE', 'g11', 'teacher')
    s = ui.account('CS-4499AEFE', 'g12')
    other = ui.account('CS-5599AEFE', 'g11')
    teacher = new_page(980)
    teacher.goto(base+'/teacher.html#p3-round-teacher')
    teacher.fill('#teacher-code', t['code'])
    teacher.fill('#teacher-password', t['password'])
    teacher.click('#teacher-login')
    teacher.wait_for_function('()=>!!window.P3Insights')
    assert teacher.evaluate("""items=>{
        const tasks=items.filter(c=>c.title&&(c.inputs.length||['truth','rpn'].includes(c.visual)));
        return tasks.length===P3Pairs.tasks.length && tasks.every(t=>
            P3Insights.topics[t.key]?.[0]===t.unit && items.some(c=>c.unit===t.unit&&P3Pairs.matches(t.key,c.key)));
    }""", bank)
    desk = teacher.locator('#p3-round-teacher')
    expect(teacher.locator('#class-course')).to_have_value('g12')
    expect(desk).to_be_visible()
    expect(desk.locator('.p3-status')).to_contain_text('0 published')
    desk.locator('input[type=file]').set_input_files(pack)
    expect(desk.locator('.p3-status')).to_contain_text('360 verified')
    expect(desk.locator('.p3-diff')).to_contain_text('Add 0')
    for width in [320,390,1080]:
        teacher.set_viewport_size(dict(width=width,height=850))
        assert desk.evaluate('d=>d.scrollWidth<=d.clientWidth+1'), width
    code = os.getenv('P3_SELECTION_TEST_CODE') or teacher.evaluate(
        "P3Teacher.selectionCode(new Set(P3Pack.ids.slice(0,2)))")
    desk.get_by_label('Offline selection code').fill(code)
    ui.click(desk, 'Apply code')
    expect(desk.locator('.p3-diff')).to_contain_text('Add 2')
    ui.click(desk, 'Include visible')
    expect(desk.locator('.p3-diff')).to_contain_text('Add 360')
    ui.request(ui.DOCS + PATH, t['token'], status=404)
    ui.click(desk, 'Publish selection to G12')
    expect(desk.locator('.p3-status')).to_contain_text('G12 now has 360')
    pub = ui.request(ui.DOCS + PATH, s['token'])
    ui.request(ui.DOCS + PATH, other['token'], status=403)
    ui.request(ui.DOCS + PATH, s['token'], {'fields':pub['fields']}, 'PATCH', 403)
    ui.request(ui.DOCS + PATH, t['token'], {'fields':dict(pub['fields'], notes={'stringValue':'reject'})}, 'PATCH', 403)
    conflict = teacher.evaluate("""async()=>{try{await ClassCloud.publishRound([],null)}catch(e){return e.message}}""")
    assert 'changed' in conflict, conflict
    # Use a valid transform so this checks the field allowlist itself.
    bad = dict(pub['fields'])
    del bad['published']
    proposal = json.loads(bad['items']['stringValue'])[:1]
    proposal[0]['note'] = 'not part of an item'
    bad['items'] = {'stringValue':json.dumps(proposal,ensure_ascii=False,separators=(',',':'))}
    ui.request(ui.DOCS+':commit', t['token'], {'writes':[{
        'update':{'name':pub['name'],'fields':bad},
        'updateTransforms':[{'fieldPath':'published','setToServerValue':'REQUEST_TIME'}]
    }]}, 'POST', 403)
    assert pub == ui.request(ui.DOCS + PATH, s['token'])
    print('No publication on import. All 360 objects verified. G11, student edits and stale publications denied.')
    student = new_page(390)
    ui.sign_in(student, base, s, route='homework')
    student.goto(base+'/#g12-flashcards')
    tile = student.locator('.p3-tile')
    expect(tile).to_contain_text('Zhao Jiachen')
    ui.click(tile, 'Choose round')
    modal = student.locator('dialog.p3-sheet[open]')
    expect(modal).to_contain_text('goes to your teacher automatically')
    for width in [320,390,1080]:
        student.set_viewport_size(dict(width=width,height=850))
        assert modal.evaluate('d=>d.scrollWidth<=d.clientWidth+1'), width
    student.set_viewport_size(dict(width=390,height=850))
    modal.locator('.p3-focus button').first.click()
    for n in range(4):
        expect(modal.locator('.eyebrow').first).to_contain_text(f'{n+1} OF 5')
        ui.click(modal, 'Show answer')
        ui.click(modal, 'Again' if n == 0 else 'Got it')
    ui.click(modal, 'Check answer')
    expect(modal.locator('.statusline')).to_contain_text('Complete each field')
    first_key = '/p3RoundChecks/' + s['uid'] + '_d15-78_1'
    ui.request(ui.DOCS + first_key, 'owner', status=404)
    modal.get_by_label('Simplest SOP').fill('A')
    modal.locator('[data-cell="1"]').click()
    ui.click(modal, 'Check answer')
    expect(modal.locator('.statusline')).to_contain_text('grid cells')
    modal.locator('[data-cell="1"]').click()
    for i in (2,4,5,6,7):
        modal.locator(f'[data-cell="{i}"]').click()
    modal.get_by_label('Simplest SOP').fill('F = A + B·C')
    ui.click(modal, 'Check answer')
    expect(modal.locator('.solution')).to_contain_text('Correct after a retry')
    # This must arrive even if the student never clicks Continue or Finish.
    expect(modal.locator('.p3-check-status')).to_contain_text('Recorded in the class report')
    first = ui.request(ui.DOCS + first_key, t['token'])['fields']
    assert [first[k]['stringValue'] for k in ('rating','outcome')] == ['again','fixed']
    ui.click(modal, 'Continue')
    expect(modal).to_contain_text('Round complete')
    expect(modal.get_by_role('button', name='Share with teacher')).to_have_count(0)
    ui.click(modal, 'Finish')
    student.wait_for_timeout(1400)
    def progress():
        return ui.request(ui.DOCS+'/progress/'+s['uid'], 'owner')
    before = progress()
    text = before['fields']['payload']['stringValue']
    entries = json.loads(text)['paperRound']
    assert len(entries) == 5 and entries['d15-78_1']['initial'] == 'miss'
    assert entries['d15-78_1']['last'] == 'corrected' and 'A + B' not in text
    student.reload()
    student.goto(base+'/#mistakes')
    expect(tile).to_contain_text('1 to revisit')
    print('Mixed round and retry persisted after reload. No text answer in the account profile.')
    ui.click(desk, 'Remove visible')
    ui.click(desk, 'Publish selection to G12')
    expect(desk.locator('.p3-status')).to_contain_text('G12 now has 0')
    ui.click(tile,'Review now')
    expect(tile).to_be_hidden()
    expect(modal).to_have_count(0)
    student.wait_for_timeout(900)
    assert before == progress()
    desk.get_by_label('Unit',exact=True).select_option('15.2')
    ui.click(desk, 'Include visible')
    ui.click(desk, 'Publish selection to G12')
    expect(desk.locator('.p3-status')).to_contain_text('G12 now has 34')
    subset = ui.request(ui.DOCS + PATH, s['token'])['fields']
    assert {item['unit'] for item in json.loads(subset['items']['stringValue'])} == {'15.2'}
    student.reload()
    expect(tile).to_contain_text('1 to revisit')
    ui.click(tile,'Review now')
    ui.click(modal,'Show answer')
    ui.click(modal,'Got it')
    ui.click(modal,'Finish')
    expect(tile).to_be_hidden()
    student.goto(base+'/#paper-3')
    expect(tile).to_contain_text('Zhao Jiachen')
    ui.click(tile,'Choose round')
    expect(modal.locator('.p3-focus button')).to_have_count(1)
    print('Withdrawal preserved progress. Republish restored the old mistake and restricted the menu to 15.2.')

    insights(teacher, student, modal, t, s, other)


def insights(teacher, student, modal, t, s, other):
    task = 'd15-70_1'
    key = '/p3RoundChecks/' + s['uid'] + '_' + task
    ui.fixture('/paperPacks/ch1-week-01-original/internal/access', {'roles':{'mapValue':{'fields':{
        t['uid']:{'stringValue':'teacher'}, other['uid']:{'stringValue':'student'}}}}})
    modal.get_by_label('Practice problem').select_option(task)
    ui.click(modal, 'With cards')
    for _ in range(4):
        ui.click(modal, 'Show answer')
        ui.click(modal, 'Got it')
    field = modal.locator('.fields input')
    field.fill('B')
    for i in (4,5,6,7):
        modal.locator(f'[data-cell="{i}"]').click()
    ui.click(modal, 'Check answer')
    # Do not prematurely freeze a miss while an independent retry is possible.
    ui.request(ui.DOCS + key, 'owner', status=404)
    commits = '**/documents:commit'
    def delay_report(route):
        if '/p3RoundChecks/' in (route.request.post_data or ''):
            route.abort()
        else:
            route.fallback()
    student.route(commits, delay_report)
    field.fill('A')
    ui.click(modal, 'Check answer')
    expect(modal.locator('.solution')).to_contain_text('Correct after a retry')
    expect(modal.locator('.p3-check-status')).to_contain_text('Sync pending')
    ui.click(modal, 'Continue')
    expect(modal.locator('.p3-report')).to_contain_text('missed, then corrected')
    expect(modal.get_by_role('button', name='Share with teacher')).to_have_count(0)
    ui.click(modal, 'Finish')
    student.wait_for_timeout(1400)
    ui.request(ui.DOCS + key, 'owner', status=404)
    paths = ['/progress/' + s['uid']]
    for folder, uid, draft in [('/g12Weeks/library/versions/', s['uid'], 'drafts'),
                               ('/paperPacks/ch1-week-01-original/handins/', other['uid'], 'studentDrafts')]:
        for n in (1,2):
            paths.append(folder + uid + '_' + str(n))
            ui.fixture(paths[-1], {'uid':{'stringValue':uid},'version':{'integerValue':str(n)}})
        paths.append(folder.rsplit('/',2)[0] + '/' + draft + '/' + uid)
        ui.fixture(paths[-1], {'sentinel':{'stringValue':'untouched'}})
    def private_docs():
        return [ui.request(ui.DOCS + path, 'owner') for path in paths]
    before = private_docs()
    student.unroute(commits, delay_report)
    student.evaluate("window.dispatchEvent(new Event('online'))")
    student.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.includes(':p3:'))")
    item = ui.request(ui.DOCS + key, t['token'])
    assert set(item['fields']) == {'task','rating','outcome','received'}
    assert 'timestampValue' in item['fields']['received']
    assert [item['fields'][k]['stringValue'] for k in ('task','rating','outcome')] == [task,'known','fixed']
    for u in (s,other):
        ui.request(ui.DOCS + key, u['token'], status=403)
        ui.request(ui.DOCS + '/p3RoundChecks', u['token'], status=403)

    def deny(actor, uid, problem, **extra):
        name = item['name'].rsplit('/',1)[0] + '/' + uid + '_' + problem
        fields = {k:{'stringValue':v} for k,v in dict(task=problem,rating='known',outcome='first',**extra).items()}
        ui.request(ui.DOCS+':commit',actor['token'],{'writes':[{
            'update':{'name':name,'fields':fields},
            'updateTransforms':[{'fieldPath':'received','setToServerValue':'REQUEST_TIME'}]
        }]},'POST',403)
    deny(other,other['uid'],task)
    deny(t,t['uid'],task)
    deny(s,other['uid'],task)
    deny(s,s['uid'],'unknown')
    deny(s,s['uid'],'d15-74_1',note='private')
    deny(s,s['uid'],task)
    ui.request(ui.DOCS+key,s['token'],method='DELETE',status=403)
    assert item == ui.request(ui.DOCS+key,'owner')
    print('Automatic report and reconnect after Finish verified. First miss and independent correction preserved. Extra fields, overwrites and student reads denied.')

    teacher.locator('[data-section="reports"]').click()
    panel = teacher.locator('#p3-insights')
    expect(panel).to_be_visible()
    if not panel.evaluate("el => el.open"):
        panel.locator('summary').first.click()
    expect(panel.locator('.ev-summary strong')).to_have_count(2)
    for grade in panel.locator('.ev-summary strong').all():
        expect(grade).to_contain_text('1 / 1')
    panel.locator('[data-mode=bank]').click()
    expect(panel.locator('canvas')).to_have_attribute('aria-label', '题库设计 · 非作答数据 · 305 张概念卡，28 道自动核对题，27 道开放题')
    panel.locator('[data-mode=gaps]').click()
    for width in (320,390,1080):
        teacher.set_viewport_size(dict(width=width,height=850))
        assert panel.evaluate('d=>d.scrollWidth<=d.clientWidth+1'), width
    expect(panel.locator('tbody tr')).to_have_count(2)
    assert panel.locator('tbody tr').first.locator('td').all_text_contents() == ['1','1','1','0']
    assert '单组化简' in panel.locator('tbody').inner_text()
    expect(panel.locator('.ev-filters')).to_contain_text('已记录 1 / 1')
    panel.get_by_label('接收日期').select_option('7')
    with teacher.expect_download() as image:
        panel.locator('.ev-primary').click()
    png = image.value.path().read_bytes()
    assert png.startswith(b'\x89PNG') and int.from_bytes(png[16:20],'big') == 2400
    ui.click(panel, 'English')
    with teacher.expect_download() as table:
        ui.click(panel,'Export CSV')
    csv = table.value.path().read_text('utf-8-sig')
    assert 'K-map' in csv and s['uid'] not in csv and s['code'] not in csv and 'untouched' not in csv
    # A failed fetch must never turn missing observations into a zero.
    pattern = '**/documents/p3RoundChecks?*'
    teacher.route(pattern,lambda route:route.abort())
    ui.click(panel,'Refresh')
    expect(panel.locator('.ev-message')).to_contain_text('No totals are shown')
    expect(panel.locator('canvas')).to_have_count(0)
    teacher.unroute(pattern)
    ui.click(panel,'Try again')
    expect(panel.locator('tbody tr')).to_have_count(2)
    expect(panel.get_by_label('Received on')).to_have_value('7')
    assert private_docs() == before
    print('Both versions count once. Aggregate PNG and CSV verified. Progress, drafts and submissions unchanged by reporting.')
    panel.locator('summary').first.click()
    extra_checks(student, modal, s, t)
    assert ui.request(ui.DOCS + key, t['token']) == item
    assert private_docs()[1:] == before[1:]
    panel.locator('summary').first.click()
    expect(panel.locator('tbody tr')).to_have_count(5)
    expect(panel.locator('.ev-filters')).to_contain_text('1 help first')
    expect(panel.get_by_label('Received on')).to_have_value('7')
    expect(panel.locator('canvas')).to_have_attribute('aria-label', re.compile('2 misses out of 3 after Got it, 1 corrected'))
    teacher.click('#sign-out')
    expect(panel.locator('canvas')).to_have_count(0)
    print('Reopening fetched current counts and kept the filter. Logout cleared charts.')


def extra_checks(student, modal, s, t):
    base = ui.DOCS + '/p3RoundChecks/' + s['uid'] + '_'
    def open_task(task, paired=True):
        ui.click(student.locator('.p3-tile'), 'Choose round')
        modal.get_by_label('Practice problem').select_option(task)
        ui.click(modal, 'With cards' if paired else 'Practice only')
        if paired:
            for _ in range(4):
                ui.click(modal, 'Show answer')
                ui.click(modal, 'Got it')
    def check(task, outcome):
        student.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.includes(':p3:'))")
        fields = ui.request(base + task, t['token'])['fields']
        assert fields['outcome']['stringValue'] == outcome
        assert fields['rating']['stringValue'] == 'known'

    open_task('d15-70_1')
    expect(modal.locator('.p3-check-status')).to_have_count(0)
    ui.click(modal, 'Show solution')
    ui.click(modal, 'Close')
    open_task('d15-77_1', paired=False)
    expect(modal.locator('.p3-check-status')).to_have_count(0)
    ui.click(modal, 'Show solution')
    ui.click(modal, 'Close')
    ui.request(base + 'd15-77_1', 'owner', status=404)

    open_task('d15-58_1')
    modal.locator('.fields input').fill('incorrect')
    ui.click(modal, 'Check answer')
    expect(modal.locator('.statusline')).to_contain_text('Recheck')
    ui.request(base + 'd15-58_1', 'owner', status=404)
    student.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    check('d15-58_1', 'miss')

    open_task('d15-74_1')
    ui.click(modal, 'Show solution')
    expect(modal.locator('.p3-check-status')).to_contain_text('Recorded')
    check('d15-74_1', 'help')
    ui.click(modal, 'Close')

    open_task('d15-50_1')
    for i in range(8):
        ones = i.bit_count()
        if ones % 2:
            modal.locator('.bitButton').nth(2*i).click()
        if ones >= 2:
            modal.locator('.bitButton').nth(2*i+1).click()
    ui.click(modal, 'Check answer')
    expect(modal.locator('.p3-check-status')).to_contain_text('Recorded')
    check('d15-50_1', 'first')
    ui.click(modal, 'Close')
    print('Exit after miss, first correct and help-first verified. Standalone practice and repeat work produced no report.')


if __name__ == '__main__':
    ui.main(scenario)
