"""Local Chrome smoke test and optional real-time recording. Uses an isolated browser context."""
from pathlib import Path
import json,sys,os,time
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
url=os.environ.get('GAME_URL',(base/'index.html').as_uri())
out=Path(os.getenv('RING_OUTPUT','/tmp/ring440'))
out.mkdir(exist_ok=True)
record='--video' in sys.argv
captions=[]
def hold(text='',seconds=3):
    if record:
        if text: captions.append([round(time.monotonic()-start,2),text])
        page.wait_for_timeout(max(seconds,5 if text else 0)*1000)
def shot(name):
    page.screenshot(path=str(out/(name+'.png')))
def click(label):
    page.get_by_role('button',name=label).first.click()
team=json.loads((base/'content/team.json').read_text())
def decision(task,wrong=False):
    ref=team['reviews'][task]
    loc('dialog input[type="radio"]').nth((int(ref['correct'])+int(wrong))%3).check()
    select(0 if task.endswith('Plan') else 2,ref['goal'])
def scene(node):
    page.goto(url+'#node='+node+'&instant=1')
    page.locator('#dialogue').wait_for()
    while page.locator('#btn-next').is_visible():page.locator('#btn-next').click()
    page.wait_for_timeout(400)
    page.locator('.choice').first.click()
def follow():
    for _ in range(35):
        page.wait_for_timeout(510)
        if loc('#ending').is_visible():return
        if loc('#objective').is_visible():
            page.keyboard.press('g')
            loc('#dialogue').wait_for(timeout=90000)
        loc('#dialogue').wait_for()
        while loc('#btn-next').is_visible():
            loc('#btn-next').click()
            if record:page.wait_for_timeout(120)
        page.wait_for_timeout(420)
        loc('.choice').first.click()
        if loc('dialog').is_visible():return
    raise RuntimeError('route')
def trial(i,value,wet=False,expected=0):
    loc('#lab-n'+str(i)).fill(str(value))
    if wet:loc('label[for=lab-s1-1]').click()
    loc('label[for=lab-e'+str(expected)+']').click()
    hold(seconds=1)
    click('Add this trial')
def select(i,v):
    loc('dialog select').nth(i).select_option(v)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome')
    size={'width':1366,'height':768}
    ctx=browser.new_context(viewport=size,reduced_motion='reduce',**({'record_video_dir':str(out),'record_video_size':size} if record else {}))
    start=time.monotonic()
    page=ctx.new_page()
    page.set_default_timeout(30000)
    loc=page.locator
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    try:
        page.goto(url)
        loc('#title-menu button').first.wait_for()
        shot('title')
        hold('The Borrowed Ring  /  A TMMi Level 2 journey by team G19',5)
        click('Begin the journey')
        hold('Start with eight questions. For this demonstration we use free play.',5)
        shot('pre')
        if record:
            click('Skip for free play')
        else:
            click('Enter the world')
            assert loc('dialog').is_visible()
            for i in range(8):loc('textarea').nth(i).fill('Test pre '+str(i))
            click('Enter the world')
        loc('#dialogue').wait_for()
        hold('Use the arrow keys to move and Enter to advance the story.',5)
        for _ in range(3):loc('#btn-next').click()
        page.wait_for_timeout(420)
        loc('.choice').first.click()
        loc('#btn-go').wait_for()
        shot('travel')
        hold('Select Go there to follow the marker. Open the menu for the field guide.',5)
        loc('#btn-menu').click();click('K1–K3 field guide')
        loc('dialog > details').nth(0).locator('summary').first.click()
        hold('K1 covers strategy and habit. K2 covers planning and control.',5)
        loc('dialog > details').nth(0).locator('summary').first.click()
        loc('dialog > details').nth(5).locator('summary').first.click()
        hold('K3 covers design, execution and the test environment.',5)
        shot('guide')
        loc('dialog button').last.click();click('Resume')
        for task,values in [('bridge',[300,300]),('remedy',[5,6,7]),('gate',[20,40,60])]:
            if task=='bridge':hold('At the crossing, the keeper claims the bridge holds in rain or sunshine.')
            elif task=='remedy':hold('Our next trial uses fictional reed paper to check a rule with a limit.')
            else:hold('Now a modified gate puts our testing strategy to the test.')
            follow()
            print(task,flush=True)
            if task=='bridge':
                hold('The old log covers dry ropes. What conditions should we reproduce?')
                decision('bridgePlan',True);select(1,'wet');select(2,'pair');click('Open the bench')
                assert 'Reconsider' in loc('dialog [role=status]').inner_text()
                hold('More dry runs still leave an important condition untested.')
                shot('misconception')
            decision(task+'Plan')
            select(1,{'bridge':'wet','remedy':'drops','gate':'stones'}[task])
            select(2,'pair' if task=='bridge' else 'spread')
            loc('dialog button').first.scroll_into_view_if_needed()
            if task=='bridge':hold('Under area 2.5, we require both wet and dry setups at the same load.')
            if task=='remedy':hold('For test design, sample the upper limit and its nearest neighbors.')
            if task=='gate':hold('Define a strategy that tests boundaries and changed interior parts.')
            shot(task+'plan')
            click('Open the bench')
            for i,v in enumerate(values):
                trial(int(task=='remedy'),v,wet=(task=='bridge' and i==1),expected=int(task=='remedy' and v==7))
                if task=='bridge' and i==0:
                    assert loc('.run').is_disabled()
                    hold('A single trial cannot satisfy a controlled comparison.')
            shot(task+'bench')
            if task=='bridge':hold('The load stays at 300 kilograms. Only the rope condition changes.')
            elif task=='remedy':hold('We predict the outcome for each input before running the cases.')
            else:hold('We compare the two endpoints with a weight near the changed tooth.')
            loc('.run').click()
            loc('.verdict button').wait_for()
            if task=='bridge':hold('The dry trial passes. The wet trial contradicts the promise.')
            elif task=='remedy':hold('The simulator disagrees with the rule exactly at its upper limit.')
            else:hold('The gate drops in the middle even though both endpoints pass.')
            shot(task+'result')
            loc('.verdict button').click()
            select(0,'1' if task=='bridge' else '2');select(1,'record');decision(task);click('Check decision')
            if task=='bridge':
                assert 'contradicted' in loc('dialog [role=status]').inner_text()
                hold('We cited the dry row by mistake. The feedback asks us to revise.')
                select(0,'2');click('Check decision')
                hold('The wet row supports a report. Update the risk with this evidence.')
            elif task=='remedy':hold('Rank the next tests by likelihood and impact. A cosmetic issue can wait.')
            else:hold('Under version control, the old approval needs fresh evidence after a change.')
            shot(task+'review')
            click('Continue the journey')
        hold('What we discovered changes the choices available at the end.')
        follow()
        shot('ending')
        hold('The ending shows discoveries. We measure learning separately.')
        click('After the journey')
        hold('Answer the same eight questions, then compare your reasoning.')
        if record:
            for i in range(8):loc('textarea').nth(i).fill('Demo only — no participant response')
        else:
            for i in range(8):loc('textarea').nth(i).fill('Test post '+str(i))
        click('Compare answers')
        loc('dialog textarea').first.scroll_into_view_if_needed()
        hold('Review the decision history. Give feedback without personal details.')
        assert loc('dialog textarea').count()==3
        shot('record')
        if not record:
            for i in range(3):loc('dialog textarea').nth(i).fill('test feedback '+str(i))
        with page.expect_download() as event:click('Download record (.json)')
        d=json.loads(event.value.path().read_text())
        assert len(d['log'])==4 and d['completed'] and len(d['post'])==8
        if not record:
            assert len(d['pre'])==8 and len(d['feedback'])==3
            (out/'synthetic.json').write_text(json.dumps(d))
        hold('Download one record. Only share it with your team if you agree.')
        assert not errors,errors
        print('PASS',flush=True)
    except Exception:
        print(errors,loc('body').inner_text()[-850:])
        shot('failed')
        raise
    finally:
        ctx.close()
        if record:
            (out/'captions.json').write_text(json.dumps(captions))
            page.video.save_as(str(out/'game.webm'))
        browser.close()
