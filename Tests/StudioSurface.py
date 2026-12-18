"""Exercise the real offline bundle using the preview test environment."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

path=Path(sys.argv[1]).resolve()
with sync_playwright() as runner:
    browser=runner.chromium.launch(executable_path=sys.argv[2],headless=True,args=[
        '--enable-unsafe-swiftshader','--use-angle=swiftshader','--allow-file-access-from-files'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    page.set_default_timeout(90000)
    page.goto(path.as_uri())
    page.locator('#save:enabled').wait_for()
    page.locator('#menu').get_by_text('Skin',exact=True).click()
    for key,value in [('Ink',83),('Finish',1),('Scar',62),('InkX',33),('Roughness',39)]:
        slider=page.locator('#studio'+key)
        slider.fill(str(value))
        assert slider.input_value()==str(value)
    with page.expect_download() as download:
        page.locator('#save').click()
    text=download.value.path().read_text()
    assert 'Studio Ink 83' in text and 'Studio Finish 1' in text and 'Studio InkX 33' in text
    page.locator('#resetCat').click()
    assert page.locator('#studioInk').input_value()=='0'
    page.locator('#undo').click()
    assert page.locator('#studioInk').input_value()=='83'
    page.locator('#menu').get_by_text('Outfits',exact=True).click()
    page.locator('[data-vault="ARM-01"]').click()
    page.locator('#controls details.inventory summary').click()
    page.locator('#studioRust').fill('71')
    page.locator('#studioTuckTop').fill('1')
    page.locator('#studioTuckLegs').fill('1')
    page.locator('#menu').get_by_text('Gear',exact=True).click()
    page.locator('[data-vault="GE1-07"]').click()
    page.locator('#controls details.inventory summary').click()
    page.locator('#rosettePreview').check()
    page.locator('#save:enabled').wait_for()
    assert page.locator('#rosettePreview').is_checked()
    page.locator('#studioPouchMount').fill('2')
    page.locator('#studioPouchYaw').fill('22')
    with page.expect_download() as equipment:
        page.locator('#save').click()
    edited=equipment.value.path().read_text()
    assert 'Rosette' not in edited
    page.locator('#rosettePreview').uncheck()
    page.locator('#save:enabled').wait_for()
    assert 'Studio Rust 71' in edited and 'Studio PouchMount 2' in edited and 'Studio Ink 83' in edited
    assert 'Pouch GE1-07' in edited
    assert 'Studio TuckTop 1' in edited and 'Studio TuckLegs 1' in edited
    print('Vault wear and pouch adjustment passed')
    browser.close()
    assert not errors,errors
    print('Skin finish, markings, HCC save, reset and undo passed')
