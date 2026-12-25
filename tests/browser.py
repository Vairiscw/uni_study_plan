"""Выполняется с запущенным Vite в чистом профиле Chromium."""
import json
import os
import tempfile
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright


def run(page, out):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(os.environ.get("PLAN_URL", "http://127.0.0.1:5173/"))

    def click(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def save(label, name):
        with page.expect_download() as info:
            click(label)
        info.value.save_as(out / name)

    def project():
        return page.evaluate("""async()=>await new Promise(resolve=>{
            const req=indexedDB.open('study-plans')
            req.onsuccess=()=>{
                const result=req.result.transaction('projects').objectStore('projects').getAll()
                result.onsuccess=()=>resolve(result.result.map(s=>s.project).sort((a,b)=>b.modified-a.modified)[0])
            }
        })""")

    def rect(item):
        return page.locator('svg rect[data-node="' + item["id"] + '"]').first

    def saved():
        page.get_by_text("Сохранено", exact=True).wait_for()

    page.get_by_text("Программная инженерия", exact=True).click()
    saved()
    # Export must work even when the development server is unreachable.
    page.context.set_offline(True)
    try:
        click("Экспорт")
        save("Скачать PDF", "template.pdf")
    finally:
        page.context.set_offline(False)
    assert (out / "template.pdf").read_bytes().startswith(b"%PDF-")
    p = project()
    subject = p["courses"][0]["items"][0]["items"][0]
    target = p["courses"][0]["items"][1]["items"][1]
    rect(subject).dblclick()
    page.locator(".inline").fill("Новая дисциплина")
    page.keyboard.press("Enter")
    saved()
    page.keyboard.press("Control+z")
    saved()
    assert project()["courses"][0]["items"][0]["items"][0]["name"] == subject["name"]
    page.keyboard.press("Control+Shift+z")
    saved()
    page.reload()
    page.locator(".catalog-open").first.click()
    saved()
    assert project()["courses"][0]["items"][0]["items"][0]["name"] == "Новая дисциплина"
    rect(subject).drag_to(rect(target), target_position={"x": 40, "y": 14})
    saved()
    assert project()["courses"][0]["items"][1]["items"][2]["id"] == subject["id"]
    choice = p["courses"][1]["items"][0]["items"][7]
    rect(choice).click()
    click("К списку дисциплин")
    click("Добавить вариант")
    saved()
    assert len(project()["courses"][1]["items"][0]["items"][7]["items"]) == 4
    click("Учебный план")
    assert page.locator("svg[data-page] text").filter(has_text="по выбору 1 (1 из 4)").count() == 1
    click("Категории")
    page.locator('button[data-node="' + p["categories"][0]["id"] + '"]').click()
    click("Цвет категории")
    page.get_by_label("HEX", exact=True).fill("#112233")
    page.get_by_label("HEX", exact=True).press("Enter")
    saved()
    assert project()["categories"][0]["color"] == "#112233"
    assert page.locator('svg[data-page] path[fill="#112233"]').count() > 2
    click("Библиотека")
    click("Новая дисциплина")
    saved()
    lib = project()["library"][0]
    page.locator('button[data-node="' + lib["id"] + '"]').drag_to(rect(target))
    saved()
    assert len(project()["library"]) == 1
    assert len(project()["courses"][0]["items"][1]["items"]) == 13
    click("Структура")
    logo = next(a for a in project()["pages"][0]["items"] if a["kind"] == "logo")
    page.locator('button[data-node="' + logo["id"] + '"]').click()
    page.locator('input[type="file"]').set_input_files({
        "name": "logo.svg", "mimeType": "image/svg+xml",
        "buffer": b'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40"><rect width="100" height="40" fill="red"/></svg>',
    })
    page.locator("svg[data-page] image").wait_for()
    saved()
    save("Сохранить JSON · Ctrl+S", "project.json")
    for fmt in ("png", "svg"):
        click("Экспорт")
        page.select_option('select[aria-label="Формат"]', fmt)
        save("Скачать " + fmt.upper(), fmt + ".zip")
        with ZipFile(out / (fmt + ".zip")) as files:
            assert files.namelist() == ["page-1." + fmt, "page-2." + fmt]
    click("Мои проекты")
    page.get_by_text("Пустой план", exact=True).click()
    click("Добавить элемент")
    click("Дисциплина")
    saved()
    assert len(project()["courses"][0]["items"][0]["items"]) == 1
    click("Мои проекты")
    page.locator('input[type="file"]').set_input_files(out / "project.json")
    page.locator("svg[data-page] image").wait_for()
    saved()
    restored = project()
    assert restored["courses"] == json.loads((out / "project.json").read_text())["courses"]
    click("Добавить курс")
    click("Добавить семестр")
    saved()
    assert len(project()["courses"]) == 5
    assert len(project()["courses"][-1]["items"]) == 1
    click("Добавить элемент")
    click("Блок по выбору")
    click("Добавить вариант")
    saved()
    assert len(project()["courses"][-1]["items"][0]["items"][0]["items"]) == 1
    click("Настройки документа")
    click("Тема и типографика")
    page.get_by_label("Семейство", exact=True).select_option("Roboto")
    page.get_by_label("Название темы", exact=True).fill("Моя тема")
    click("Сохранить")
    saved()
    assert project()["themes"][-1]["family"] == "Roboto"
    click("Закрыть")
    click("Предпросмотр")
    assert page.locator("svg[data-page] rect[data-node]").count() == 0
    click("Редактор")
    click("Все страницы")
    assert page.locator("svg[data-page]").count() == 2
    click("Все страницы")
    click("Добавить страницу")
    click("Свободная страница")
    saved()
    assert len(project()["pages"]) == 3
    click("Удалить страницу")
    saved()
    assert len(project()["pages"]) == 2
    assert not errors, errors
    print("Сценарии Chromium пройдены")


if __name__ == "__main__":
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as output:
        browser = pw.chromium.launch(executable_path=os.environ.get("PLAN_CHROME"))
        page = browser.new_page(viewport={"width": 1500, "height": 920})
        page.set_default_timeout(10000)
        run(page, Path(os.environ.get("PLAN_TEST_OUTPUT", output)))
        browser.close()
