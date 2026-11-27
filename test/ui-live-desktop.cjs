// UI flow test: human player clicks through every modal type while AI plays.
// Fails on any page error / console error.
const puppeteer = require('puppeteer-core');

(async () => {
    const browser = await puppeteer.launch({
        executablePath: '/usr/bin/google-chrome',
        headless: 'new',
        args: ['--no-sandbox', '--disable-gpu', '--window-size=1400,900'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

    await page.goto('https://nexoroo.netlify.app/?demo=imperial', { waitUntil: 'networkidle0' });
    await page.waitForSelector('.board-svg', { timeout: 10000 });

    const PRIORITY = [/^Draw$/, /^Continue$/, /^Buy$/, /^Roll dice$/, /^End turn$/, /^Done$/, /^Stay$/, /^Walk away$/, /^Leave$/, /^Serve the turn$/, /^Pay /, /^Fight it/, /^Pass$/, /^Accept$/, /^Decline$/];
    let clicks = 0, shots = 0;
    const seen = new Set();
    const t0 = Date.now();
    while (Date.now() - t0 < 75000 && clicks < 120) {
        const found = await page.evaluate((prio) => {
            const btns = [...document.querySelectorAll('button')].filter(b => !b.disabled);
            const modal = document.querySelector('.modal');
            const scope = modal ? [...modal.querySelectorAll('button')].filter(b => !b.disabled) : btns;
            for (const p of prio) {
                const re = new RegExp(p.source, p.flags);
                const b = scope.find(x => re.test(x.textContent.trim()));
                if (b) { b.click(); return b.textContent.trim(); }
            }
            return null;
        }, PRIORITY.map(r => ({ source: r.source, flags: r.flags })));
        if (found) {
            clicks++;
            const key = found.split(' - ')[0].slice(0, 24);
            if (!seen.has(key) && (found === 'Draw' || found.startsWith('Pay') || found === 'Buy' || found === 'Continue')) {
                seen.add(key);
            }
            if (['Draw', 'Buy', 'Continue'].includes(found) && shots < 6) {
                await new Promise(r => setTimeout(r, 350));
                await page.screenshot({ path: `/tmp/ui-flow-${shots++}.png` });
            }
        }
        await new Promise(r => setTimeout(r, 450));
    }
    const state = await page.evaluate(() => ({
        turn: document.querySelector('.hub-day')?.textContent,
        modals: document.querySelectorAll('.modal').length,
        logLines: document.querySelectorAll('.logline').length,
    }));
    console.log('clicks:', clicks, 'state:', JSON.stringify(state));
    await page.screenshot({ path: '/tmp/ui-final.png' });
    if (errors.length) { console.log('ERRORS:'); errors.slice(0, 10).forEach(e => console.log(e)); process.exit(1); }
    console.log('NO ERRORS');
    await browser.close();
})().catch(e => { console.error('FATAL', e.message); process.exit(1); });
