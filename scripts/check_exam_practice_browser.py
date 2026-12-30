"""Run against the local Auth and Firestore emulators via check_weekly_browser."""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts import check_weekly_browser as ui


def check(base, new_page):
    p = new_page(320)
    p.goto(base + '/#practice')
    expect(p.locator('.grid .unit').first).to_be_visible()
    today = p.evaluate("Math.floor((Date.now()+8*3600000)/86400000)")
    bank = p.request.get(base+'/bank.json').json()['topics']
    key = 'cs-guest-ch1-v1:/'

    def state(*missing):
        return dict(guide='skip', days=[], tries={}, passed={}, recent={}, sessions={}, cards={},
                    reviews={}, logs={}, skillWins={str(i): [0, 1, 2] for i in range(24) if i not in missing})

    def load(data):
        p.evaluate('([k,v])=>localStorage.setItem(k, JSON.stringify(v))', [key, data])
        p.reload()
        expect(p.locator('.grid .unit').first).to_be_visible()

    def read():
        return p.evaluate('k=>JSON.parse(localStorage.getItem(k))', key)

    def fits(scope):
        assert scope.evaluate("""node=>document.documentElement.scrollWidth<=innerWidth+1 &&
          [...node.querySelectorAll('.exam-word')].every(w=>{
            const a=w.getBoundingClientRect();
            const b=node.getBoundingClientRect();
            return a.left>=b.left-1&&a.right<=b.right+1&&a.right<=innerWidth+1&&getComputedStyle(w).whiteSpace==='nowrap'
          })"""), scope.inner_text()[:100]

    def snap(which):
        if os.getenv('EXAM_SCREENSHOTS'):
            p.screenshot(path=str(Path(os.environ['EXAM_SCREENSHOTS']) / (which+'.png')))

    # Return to the same due item even when it has no specific variant.
    # A retry of an original miss should reopen its own disclosure instead.
    data = state(2)
    data['reviews']['2'] = dict(day=today-1, stage=0, due=today, sourceItem=0, lastItem=0)
    data['skillMisses'] = {'2': [dict(index=0, corrected=False, via=1)]}
    load(data)
    p.goto(base + '/#mistakes')
    row = p.locator('.mistake[data-skill="2"]')
    review = row.locator(':scope > .book-line button')
    review.click()
    p.locator('.lesson .session .exit').click()
    expect(review).to_be_focused()
    p.keyboard.press('Enter')
    index = read()['sessions']['single']['item']
    p.get_by_label('Your answer', exact=True).fill(bank[0]['skills'][2]['items'][index]['answer'])
    ui.click(p, 'Check answer')
    ui.click(p, 'Back to mistakes')
    expect(review).to_be_focused()
    row.locator(':scope > details > summary').click()
    retry = row.locator('.original-miss[data-variant="0"] .book-line button')
    retry.click()
    p.locator('.lesson .session .exit').click()
    expect(retry).to_be_visible()
    expect(retry).to_be_focused()
    p.goto(base + '/#practice')

    # A due mistake uses a new example. The hint path stays at the current
    # stage and the results screen must match the next Shanghai review day.
    for hinted in (False, True):
        data = state(2)
        data['reviews']['2'] = dict(day=today-1, stage=0, due=today, sourceItem=0, lastItem=0)
        data['skillMisses'] = {'2': [dict(index=0, corrected=False, via=1)]}
        load(data)
        daily = p.locator('[data-goal=daily]')
        expect(daily).to_contain_text('Binary to hex · Missed question')
        daily.click()
        expect(p.locator('.review-context')).to_contain_text('Missed question')
        index = read()['sessions']['daily']['item']
        assert index != 0
        if hinted:
            p.locator('.question summary').click()
        p.get_by_label('Your answer', exact=True).fill(bank[0]['skills'][2]['items'][index]['answer'])
        ui.click(p, 'Check answer')
        ui.click(p, 'See results')
        expect(p.locator('.check-finish')).to_contain_text(
            'Correct with a hint' if hinted else 'Recalled without a hint')
        assert read()['reviews']['2']['due'] == today + (1 if hinted else 3)
        p.reload()
        expect(daily).to_contain_text('1 / 1')

    # Re-enter a topic with just one skill left. A hint cannot earn a win.
    data = state(1)
    load(data)
    p.locator('.grid .unit').first.click()
    prompt = p.locator('.question h2')
    expect(prompt).to_contain_text('8-bit unsigned')
    p.locator('.question summary').click()
    number = read()['sessions']['skills-0']['item']
    p.get_by_label('Your answer', exact=True).fill(bank[0]['skills'][1]['items'][number]['answer'])
    ui.click(p, 'Check answer')
    assert '1' not in read()['skillWins']
    print('Topic practice skipped three mastered skills. A hinted answer earned no win.')

    for width in [320, 390, 1024]:
        p.set_viewport_size(dict(width=width, height=780))
        for skill in [2, 6, 3, 8]:
            data = state(skill)
            data['skillWins'][str(skill)] = [0, 1]
            load(data)
            p.locator('[data-goal=daily]').click()
            expect(prompt).to_be_visible()
            fits(p.locator('.question'))
            current = read()['sessions']['daily']
            assert current['ids'] == [skill] and current['item'] not in [0, 1]
            item = bank[skill//4]['skills'][skill%4]['items'][current['item']]
            if skill == 2:
                bits = prompt.locator('.exam-operand')
                assert len(bits.inner_text()) == 8 and ' ' not in bits.inner_text()
            if skill == 6:
                expect(prompt.locator('.exam-cells>span')).to_have_count(8)
            field = p.get_by_label('Your answer', exact=True)
            answer = item['answer']
            if skill == 3:
                answer = answer[:4] + ' ' + answer[4:]
            field.fill(answer)
            assert field.evaluate("i=>i.scrollWidth<=i.clientWidth+1")
            if width == 320:
                snap('skill'+str(skill))
            ui.click(p, 'Check answer')
            expect(p.locator('.mastery-note')).to_contain_text('Mastered')
            result = p.locator('.question .feedback.yes')
            expect(result).to_be_focused()
            key_answer = result.locator('.fb-answer')
            expect(key_answer).to_be_in_viewport()
            expect(result.locator('.fb-why')).to_be_visible()
            if skill == 3:
                # The explanation can repeat the BCD pattern below the key.
                expect(key_answer.locator('.exam-groups>span')).to_have_count(2)
            if skill == 8:
                assert len(key_answer.locator('.exam-word').inner_text()) == 7
            fits(p.locator('.question'))
            after = read()
            assert len(after['skillWins'][str(skill)]) == 3 and after['days'] == [today]
            assert len(after['logs'][str(today)]) == 1
            ui.click(p, 'See results')
            expect(p.locator('.end')).to_contain_text('1 of 1 correct')
            p.reload()
            expect(p.locator('[data-goal=daily]')).to_contain_text('1 / 1')
            assert not p.locator('.more-practice').count()
        print('Verified hex, register, BCD and seven-bit ASCII at', width, 'px')
    load(state())
    expect(p.locator('[data-goal=daily]')).to_contain_text('Caught up')
    p.locator('[data-goal=daily]').click()
    assert not read()['days'] and not read()['sessions']
    p.locator('.grid .unit').first.click()
    expect(prompt).to_be_visible()
    p.get_by_label('Your answer', exact=True).fill('0')
    ui.click(p, 'Check answer')
    assert read()['skillWins']['0'] == [] and read()['skillWins']['1'] == [0, 1, 2]
    assert read()['reviews']['0']['due'] == today + 1

    # Keep these synthetic prompts separate from the login and history scenarios.
    probe = new_page(320)
    probe.goto(base + '/#skill/14')
    probe.wait_for_selector('.question h2')
    working = probe.locator('.exam-working textarea')
    expect(working).to_be_visible()
    assert working.evaluate('el => !el.form && !el.name')
    catalog = Path(__file__).with_name('check_exam_catalog.js').read_text('utf-8')
    for width in (320, 1024):
        probe.set_viewport_size(dict(width=width, height=780))
        result = probe.evaluate(catalog)
        assert not result['bad'], result
        assert result['kmap'] >= 2 and result['sum'] >= 2 and result['tabs'] >= 10, result
        assert all(result['groups'].get(group) for group in
                   ('main', 'rewrite', 'studio', 'choice', 'check', 'weekly', 'case', 'review')), result
        print('Verified', sum(result['groups'].values()), 'practice renders at', width, 'px')
    probe.close()

    # Render the actual floating-point components with synthetic data.
    for width in [320, 390, 1024]:
        p.set_viewport_size(dict(width=width, height=740))
        p.evaluate("""()=>{
            const app=document.getElementById('app');
            const section=document.createElement('section');
            section.className='p3-round p3-body';
            app.replaceChildren(section);
            P3Practice.exercise(section,{q:'Convert the two fields.',visual:'bits',
              table:[['Mantissa','Exponent'],['0.01010','0100']],
              inputs:[['Mantissa','010100'],['Exponent','0011']],a:'Check both fields.'},
              ()=>{},()=>true,false);
        }""")
        expect(p.locator('.exam-fields th')).to_have_text(['Mantissa', 'Exponent'])
        fits(p.locator('.p3-body'))
        p.get_by_label('Mantissa', exact=True).fill('01 0100')
        p.get_by_label('Exponent', exact=True).fill('0011')
        ui.click(p, 'Check answer')
        expect(p.locator('.statusline')).to_have_text('Correct.')
        fits(p.locator('.p3-body'))
        if width == 320:
            snap('float')
        p.goto(base+'/board.html')
        p.locator('.board-menu nav a').nth(2).click()
        expect(p.locator('.board-question .exam-operand')).to_have_count(1)
        assert len(p.locator('.board-question .exam-operand').inner_text()) == 12
        fits(p.locator('.board-question'))
        if width == 320:
            snap('board')
        p.goto(base+'/#practice')
        expect(p.locator('.grid .unit').first).to_be_visible()
    print('No empty or padded rounds. An intentional miss reopened only the selected skill. Paper 3 and board fit.')

    # A real authenticated profile round-trip. Only a test account in demo-weekly-9618.
    s = ui.account('CS-02FE6B27', 'g11')
    data = state(1, 2)
    data['skillWins']['1'] = [0, 1]
    data['skillWins']['2'] = [0, 1]
    data['days'] = [today-10]
    data['cards'] = {'1': True}
    path = '/progress/'+s['uid']
    ui.fixture(path, dict(payload={'stringValue': json.dumps(data)}, version={'integerValue': '0'},
                          revision={'integerValue': '1'}))
    learner = new_page(390)
    learner.goto(base+'/#practice')
    ui.click(learner, 'Sign in or switch local profile')
    learner.fill('#student-code', s['code'])
    learner.fill('#student-password', s['password'])
    learner.locator('.student-login button[type=submit]').click()
    ui.click(learner, "Not now")
    expect(learner.locator('[data-goal=daily]')).to_contain_text('2 short questions')
    learner.locator('[data-goal=daily]').click()
    for pos in range(2):
        field = learner.get_by_label('Your answer', exact=True)
        expect(field).to_be_visible()
        prompt = learner.locator('.question h2').text_content()
        item = learner.evaluate("""([text,skills])=>skills.slice(1,3)
            .flatMap(s=>s.items.slice(2)).find(q=>ExamLayout.stem(q.prompt)===text)""",
                                [prompt, bank[0]['skills']])
        assert item, prompt
        field.fill(item['answer'])
        ui.click(learner, 'Check answer')
        expect(learner.locator('.mastery-note')).to_contain_text('Mastered')
        if not pos:
            ui.click(learner, 'Continue')
    ui.click(learner, 'See results')
    learner.wait_for_function("()=>!Object.keys(sessionStorage).some(k=>k.startsWith('cs-pending:')&&!k.endsWith(':goals'))")
    cloud = json.loads(ui.request(ui.DOCS+path, s['token'])['fields']['payload']['stringValue'])
    assert cloud['cards'] == data['cards'] and cloud['days'] == [today-10, today]
    assert len(cloud['logs'][str(today)]) == 2
    assert all(len(v) == 3 for v in cloud['skillWins'].values())
    learner.reload()
    expect(learner.locator('[data-goal=daily]')).to_contain_text('2 / 2')
    print('Short daily history survived cloud save and reload. Earlier attendance and cards intact.')


if __name__ == '__main__':
    ui.main(check)
