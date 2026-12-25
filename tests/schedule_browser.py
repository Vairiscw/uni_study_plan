"""Chromium integration tests. Uses both supplied workbooks in tests/fixtures."""
import json
import os
import tempfile
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from playwright.sync_api import sync_playwright


def project_from_menu(page,kind,name=''):
    return page.evaluate("""async ([kind,name])=>await new Promise(resolve=>{
        const req=indexedDB.open('study-plans')
        req.onsuccess=()=>{
            const result=req.result.transaction('projects').objectStore('projects').getAll()
            result.onsuccess=()=>resolve(result.result.map(s=>s.project).find(p=>p.kind===kind&&(!name||name===p.name)))
        }
    })""",[kind,name])


def run(page, out):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(os.environ.get('PLAN_URL', 'http://127.0.0.1:5173/'))

    def click(name):
        page.get_by_role('button', name=name, exact=True).first.click()

    def select(label, value):
        page.get_by_label(label, exact=True).select_option(value)

    def save(name, file):
        with page.expect_download(timeout=20000) as info:
            click(name)
        info.value.save_as(out / file)

    def project(kind='schedule'):
        page.get_by_text('Сохранено', exact=True).wait_for()
        return page.evaluate("""async kind=>await new Promise(resolve=>{
            const req=indexedDB.open('study-plans')
            req.onsuccess=()=>{
                const result=req.result.transaction('projects').objectStore('projects').getAll()
                result.onsuccess=()=>resolve(result.result.map(s=>s.project).filter(p=>p.kind===kind).sort((a,b)=>b.modified-a.modified)[0])
            }
        })""", kind)

    def current():
        db = project()['scheduling']
        return next(s for s in db['sheets'] if s['id'] == db['view']['active'])

    def import_file(course, mode='data'):
        if not page.locator('.modal.importSchedule').count():
            click('Импорт XLSX')
        page.locator('input[accept=".xlsx"]').set_input_files('tests/fixtures/course-%d.xlsx' % course)
        select('Импорт', mode)
        click('Импортировать расписание')
        return current()

    def export(file, scope='shown'):
        click('Экспорт')
        fmt = file.split('.')[-1]
        select('Формат', fmt)
        select('Область', scope)
        save('Скачать ' + fmt.upper(), file)

    click('Импорт XLSX')
    click('Закрыть')
    assert page.locator('.catalog-open').count()==0
    click('Импорт XLSX')
    s = import_file(3)
    assert len(s['groups']) == 4 and len(s['days']) == 6 and len(s['events']) == 38
    assert {a['name']: len(a['options']) for a in s['blocks']} == {'АК №5': 3, 'АК №6': 2, 'АК №7': 3}
    assert len([a for a in s['events'] if a['address'] == 'C7']) == 2
    assert any(e['start'] == 1080 and e['end'] == 1165 for e in s['events'])
    assert any(e['start'] == 1175 and e['end'] == 1260 for e in s['events'])
    assert page.locator('.schedule-paper text').filter(has_text='UX/UI').count() >= 2
    page.screenshot(path=str(out / 'schedule-classic.png'))
    export('classic.xlsx')
    select('Представление', 'timeline')
    select('Пресет', 'Academic')
    assert current()['preset'] == 'Academic'
    page.screenshot(path=str(out / 'schedule-academic.png'))
    export('academic.pdf')
    export('timeline.xlsx')
    with ZipFile(out / 'timeline.xlsx') as z:
        data = ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
        assert len(data.findall('.//{*}row')) == 39
        visual = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
        assert len(visual.findall('.//{*}mergeCell')) > 20
    select('Представление', 'table')
    select('Параллельные занятия', 'compact')
    assert page.locator('.slot-hit[data-lesson*=","]').count() >= 2
    click('Весь курс')
    page.get_by_label('Индивидуальная траектория').check()
    page.locator('.modal.trajectory details input').first.check()
    click('Закрыть')
    assert project()['scheduling']['view']['track']
    click('Траектория')
    page.locator('.modal.trajectory').get_by_role('button', name='Весь курс').click()
    click('Закрыть')
    first = import_file(1)
    assert len(first['groups']) == 7 and len(first['days']) == 6
    assert any(e['start'] == 690 for e in first['events'])
    assert any(e['start'] == 780 for e in first['events'])
    export('courses.xlsx', 'all')
    raw = import_file(3, 'source')
    assert not raw['events'] and raw['source']
    assert len([c for c in raw['source']['cells'] if c['rows'] > 1 or c['cols'] > 1]) > 50
    export('source.xlsx')
    original = next(c for c in raw['source']['cells'] if c['rows']*c['cols']>1)
    page.locator('[data-cell-id="'+original['id']+'"]').click()
    click('Разделить')
    assert len(current()['source']['cells']) > len(raw['source']['cells'])
    page.keyboard.press('Control+z')
    assert len(current()['source']['cells']) == len(raw['source']['cells'])
    click('Новое расписание')
    click('Стандартная сетка ВШПИ')
    for i in range(2, 5):
        click('Добавить группу')
        page.locator('.modal').get_by_label('Название группы', exact=True).fill('Группа ' + str(i))
        click('Добавить')
    s = current()
    assert len(s['groups']) == 4
    a = page.locator('[data-cell-kind="empty"]').first
    b = page.locator('[data-cell-kind="empty"]').nth(3)
    a.drag_to(b)
    click('Объединить ячейки')
    click('Создать общее занятие')
    s = current()
    assert len(s['events']) == 1 and len(s['events'][0]['groups']) == 4
    page.get_by_label('Название занятия', exact=True).fill('Общая лекция')
    page.get_by_label('Название занятия', exact=True).press('Enter')
    assert current()['events'][0]['name'] == 'Общая лекция'
    click('Разделить занятие')
    click('Сохранить связь между группами')
    assert page.locator('[data-cell-kind="lesson"]').count() == 4
    page.keyboard.press('Control+z')
    assert page.locator('[data-cell-kind="lesson"]').count() == 1
    click('Объединить ячейки')
    page.locator('[data-cell-kind="lesson"]').first.click(position={'x':20,'y':20})
    page.locator('[data-cell-kind="empty"]').nth(3).click()
    assert page.locator('.range-outline').count()==1
    page.keyboard.press('Control+m')
    page.locator('.modal.merge').get_by_text('Визуальное объединение', exact=True).click()
    assert len(current()['events']) == 1
    assert page.locator('[data-cell-kind="visual"]').count() == 1
    click('Разделить')
    assert len(current()['merges']) == 0
    assert current()['events'][0]['name']=='Общая лекция'
    page.locator('[data-cell-kind="empty"]').first.dblclick()
    assert len(current()['events']) == 2
    page.get_by_label('Название занятия', exact=True).fill('Новое занятие')
    page.get_by_label('Название занятия', exact=True).press('Enter')
    page.locator('[data-cell-kind="lesson"]').last.drag_to(page.locator('[data-cell-kind="empty"]').nth(4))
    assert current()['events'][1]['start'] == 730
    click('Выбрать ячейки')
    page.locator('[data-cell-kind="lesson"]').first.drag_to(page.locator('[data-cell-kind="lesson"]').last)
    click('Объединить ячейки')
    click('Сохранить все занятия в одном блоке')
    assert len(current()['events']) == 2
    assert page.locator('[data-cell-kind="visual"]').count() == 1
    click('Разделить')
    select('Представление', 'timeline')
    page.locator('[data-cell-kind="lesson"]').last.click()
    handle = page.locator('.resize.end').first
    box = handle.bounding_box()
    page.mouse.move(box['x'] + 10, box['y'] + 3)
    page.mouse.down()
    page.mouse.move(box['x'] + 10, box['y'] + 20)
    page.mouse.up()
    assert current()['events'][1]['end'] > 815
    save('Сохранить JSON · Ctrl+S', 'scheduled.json')
    page.reload()
    page.locator('.catalog-open').filter(has_text='3 курс ВШПИ').click()
    assert len(project()['scheduling']['sheets']) == 4
    click('Мои проекты')
    click('Пустой план')
    assert page.locator('svg[data-page]').count() == 1
    assert 'scheduling' not in project('plan')
    click('Мои проекты')
    assert page.locator('.home-section').nth(0).locator('.catalog-open').count()==1
    assert page.locator('.home-section').nth(1).locator('.catalog-open').count()==1
    page.locator('.catalog-open').filter(has_text='3 курс ВШПИ').click()
    assert 'courses' not in json.loads((out / 'scheduled.json').read_text())
    page.locator('.schedule-paper').first.wait_for()
    page.keyboard.press('Control+z')
    page.keyboard.press('Control+Shift+z')
    assert len(current()['events']) == 2
    assert current()['events'][0]['name'] == 'Общая лекция'
    click('Мои проекты')
    page.locator('input[type=file]').set_input_files(out/'scheduled.json')
    page.locator('.schedule-paper').first.wait_for()
    click('Мои проекты')
    assert page.locator('.home-section').nth(1).locator('.catalog-open').count()==2
    plan=project_from_menu(page, 'plan')
    old=json.loads((out/'scheduled.json').read_text())
    legacy={**plan, 'version':2, 'scheduling':old['scheduling']}
    del legacy['kind']
    legacy['name']='Проект версии 2'
    legacy['scheduling']['active']=True
    original=legacy['scheduling']['sheets'][0]['events'][0]
    legacy['library']=[{'id':original['subject'],'kind':'subject','name':'Дисциплина','style':{}}]
    page.evaluate('''async p=>await new Promise((resolve,reject)=>{
        const req=indexedDB.open('study-plans')
        req.onsuccess=()=>{
          const tx=req.result.transaction('projects','readwrite')
          tx.objectStore('projects').put({project:p,past:[],future:[]},p.id)
          tx.oncomplete=resolve
          tx.onabort=reject
        }
    })''',legacy)
    page.reload()
    page.locator('.catalog-open').filter(has_text='Проект версии 2 · Расписание').wait_for()
    page.reload()
    page.locator('.catalog-open').filter(has_text='Проект версии 2 · Расписание').wait_for()
    assert page.locator('.home-section').nth(1).locator('.catalog-open').count()==3
    assert page.locator('.home-section').nth(0).locator('.catalog-open').count()==1
    page.screenshot(path=str(out/'projects.png'))
    page.locator('.catalog-open').filter(has_text='Проект версии 2 · Расписание').click()
    migrated=project_from_menu(page, 'schedule','Проект версии 2 · Расписание')
    subject=migrated['scheduling']['sheets'][0]['events'][0]['subject']
    assert subject!=original['subject']
    assert any(a['id']==subject for a in migrated['library'])
    assert not errors, errors
    print('Сценарии расписания пройдены')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as output:
        browser = pw.chromium.launch(executable_path=os.environ.get('PLAN_CHROME'))
        page = browser.new_page(viewport={'width': 1500, 'height': 920})
        page.set_default_timeout(10000)
        run(page, Path(os.environ.get('PLAN_TEST_OUTPUT', output)))
        browser.close()
