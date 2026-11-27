// Save/load flow: play some turns, save, quit to menu, load, verify same game resumes.
const puppeteer = require('puppeteer-core');

(async () => {
    const browser = await puppeteer.launch({
        executablePath: '/usr/bin/google-chrome',
        headless: 'new',
        args: ['--no-sandbox', '--disable-gpu'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    page.on('dialog', d => d.accept());

    // demo mode is a guest game (no saves), so build a real game from the setup screen
    await page.goto('http://localhost:8124/', { waitUntil: 'networkidle0' });
    await page.waitForSelector('.setup', { timeout: 10000 });
    await page.evaluate(() => {
        const inputs = [...document.querySelectorAll('.setup-player input')];
        inputs[0].value = 'Jay';
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Start game');
        btn.click();
    });
    await page.waitForSelector('.board-svg', { timeout: 10000 });

    // play 6 human actions
    for (let i = 0; i < 6; i++) {
        await page.evaluate(() => {
            const prio = ['Draw', 'Continue', 'Roll dice', 'End turn', 'Done', 'Pass', 'Walk away', 'Stay', 'Leave'];
            const modal = document.querySelector('.modal');
            const scope = modal ? [...modal.querySelectorAll('button')] : [...document.querySelectorAll('button')];
            for (const p of prio) {
                const b = (scope).find(x => !x.disabled && x.textContent.trim().startsWith(p));
                if (b) { b.click(); return; }
            }
        });
        await new Promise(r => setTimeout(r, 1200));
    }
    const before = await page.evaluate(() => document.querySelector('.hub-day')?.textContent);

    // save
    await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Save');
        b.click();
    });
    await new Promise(r => setTimeout(r, 800));

    // quit to menu (confirm dialog auto-accepted), then load
    await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Menu');
        b.click();
    });
    await page.waitForSelector('.setup', { timeout: 10000 });
    const saveCount = await page.evaluate(() => document.querySelectorAll('.save-row').length);
    await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Load');
        b.click();
    });
    await page.waitForSelector('.board-svg', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 500));
    const after = await page.evaluate(() => document.querySelector('.hub-day')?.textContent);
    console.log('before:', JSON.stringify(before), 'after:', JSON.stringify(after), 'saves listed:', saveCount);
    if (errors.length) { errors.forEach(e => console.log(e)); process.exit(1); }
    console.log(before === after && saveCount > 0 ? 'SAVE/LOAD OK' : 'SAVE/LOAD MISMATCH');
    await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
