"""Optional real browser regression. pip install playwright; use installed Chromium.
Usage: python scripts/browser_smoke.py (synthetic data only).
"""
import json,os,shutil,socket,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    proc=subprocess.Popen([sys.executable,str(ROOT/'server.py'),'--db',str(Path(tmp)/'demo.db'),'--port',str(port),'--questions',str(ROOT/'demo_questions_editors.json'),'--taxonomy',str(ROOT/'taxonomy_demo.json')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:urllib.request.urlopen(base,timeout=.2).close();break
            except OSError:time.sleep(.05)
        with sync_playwright() as p:
            chromium=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('chromium-browser')
            browser=p.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox'])
            ctx=browser.new_context();page=ctx.new_page();page.set_default_timeout(5000)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            def card(prompt):return page.locator('article').filter(has=page.get_by_role('heading',name=prompt,exact=True))
            def wait_saved(c):expect(c.get_by_text('Saved on server',exact=True)).to_be_visible()
            page.goto(base+'/demo/student-a');expect(page.locator('#student-overview')).to_be_visible()
            binary='Convert the binary number 1010 to denary.'
            page.get_by_role('tab',name='Practice',exact=True).click();page.locator('#pane-practice .practice-controls select').nth(1).select_option('demo-d1')
            c=card(binary);c.get_by_label('Your answer').fill('10');wait_saved(c)
            page.reload();page.get_by_role('tab',name='Practice',exact=True).click();page.locator('#pane-practice .practice-controls select').nth(1).select_option('demo-d1');c=card(binary);expect(c.get_by_label('Your answer')).to_have_value('10');c.get_by_role('button',name='Submit answer').click();expect(page.get_by_text('Submitted.',exact=True)).to_be_visible()
            expect(c.get_by_label('Your answer')).to_have_value('')
            page.goto(base+'/demo/teacher');page.get_by_role('tab',name='Assignments',exact=True).click();expect(page.get_by_role('heading',name='Assign homework or a mock exam')).to_be_visible()
            # Use the same public local HTTP API as the teacher UI.
            response=page.request.post(base+'/api/activities/create',data={'learner':'student-a','title':'Mock test','mode':'exam','questions':['demo-d1','demo-editor-1','demo-editor-2','demo-editor-3'],'tutor_allowed':False,'duration_seconds':120},headers={'Origin':base});assert response.status==201,response.text()
            page.goto(base+'/demo/student-a');page.get_by_role('button',name='Begin',exact=True).click()
            expect(page.get_by_role('button',name='Submit whole paper')).to_be_visible()
            c=card(binary);c.get_by_label('Your answer').fill('10');wait_saved(c)
            working=card('Convert the binary number 110101 to denary. Show your working.');working.get_by_label('Show your working').fill('32+16');wait_saved(working)
            table=card('Complete the truth table for X = A AND NOT B.');table.get_by_label('Row 1, X').select_option('0');wait_saved(table)
            diagram=card('Draw a star network containing one switch and three computers.');diagram.get_by_role('button',name='Add component').click();wait_saved(diagram)
            page.reload();expect(card(binary).get_by_label('Your answer')).to_have_value('10');expect(card('Convert the binary number 110101 to denary. Show your working.').get_by_label('Show your working')).to_have_value('32+16');expect(card('Complete the truth table for X = A AND NOT B.').get_by_label('Row 1, X')).to_have_value('0');expect(card('Draw a star network containing one switch and three computers.').get_by_text('1: Computer',exact=False).first).to_be_visible()
            expect(page.get_by_role('button',name='Voice tutor',exact=False)).to_have_count(0)
            page.on('dialog',lambda d:d.accept());page.get_by_role('button',name='Submit whole paper').click();expect(page.get_by_text('Paper submitted: 4 answered, 0 blank.',exact=True)).to_be_visible();expect(page.locator('#student-overview')).to_be_visible()
            page.goto(base+'/demo/teacher');expect(page.get_by_text('5 submissions',exact=False)).to_be_visible()
            assert not errors,errors
            browser.close()
            print('Chromium smoke passed: practice draft, reload, submission, timed paper, four answer editors, whole-paper submission, teacher view.')
    finally:
        proc.terminate();proc.wait(timeout=5)
