const { chromium } = require('playwright');

const baseURL = process.env.QA_BASE_URL || 'http://localhost:3205';
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const users = {
  a: { email: 'messenger.qa.a@example.invalid', password: process.env.MESSENGER_QA_A_PASSWORD, id: '3f1013fc-ccd9-4213-adf1-8d1aa6672f83' },
  b: { email: 'messenger.qa.b@example.invalid', password: process.env.MESSENGER_QA_B_PASSWORD, id: '98925ef8-42d4-4107-8760-547d243108f4' },
};

async function login(page, user) {
  await page.goto(`${baseURL}/login?next=%2Fmessages`);
  await page.getByLabel('Email', { exact: true }).fill(user.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: /^(Đăng nhập|Log in)$/ }).click();
  await page.waitForURL('**/messages', { timeout: 15_000 });
}

async function main() {
  if (!users.a.password || !users.b.password) throw new Error('MESSENGER_QA_CREDENTIALS_REQUIRED');
  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const aContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const bContext = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const a = await aContext.newPage();
  const b = await bContext.newPage();
  a.on('dialog', async (dialog) => { await dialog.accept(); });
  await aContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
  const result = { login: {}, request: {}, messaging: {}, reply: {}, hide: {}, responsive: {}, errors: [] };
  try {
    await Promise.all([login(a, users.a), login(b, users.b)]);
    result.login.a = (await a.url()).endsWith('/messages');
    result.login.b = (await b.url()).endsWith('/messages');

    // Use the real profile action; do not call the API directly.
    await a.goto(`${baseURL}/profile/${users.b.id}`);
    const messageAction = a.getByRole('button', { name: /Nhắn tin|Message/i });
    result.request.profileActionVisible = await messageAction.count() > 0;
    if (result.request.profileActionVisible) await messageAction.click();
    await b.goto(`${baseURL}/messages?tab=requests`);
    result.request.api = await b.evaluate(async () => {
      const r = await fetch('/api/messages/requests');
      return { status: r.status, body: await r.json() };
    });
    await b.getByText('Muốn nhắn tin với bạn').waitFor({ timeout: 5_000 }).catch(() => undefined);
    result.request.inboxText = await b.locator('body').innerText();
    const accept = b.getByRole('button', { name: /Chấp nhận|Accept/i });
    result.request.acceptVisible = await accept.count() > 0;
    if (result.request.acceptVisible) await accept.first().click();

    // Open the conversation in both clients after accepting the request.
    await a.reload();
    await a.goto(`${baseURL}/messages`);
    await b.goto(`${baseURL}/messages`);
    await Promise.all([a.waitForTimeout(700), b.waitForTimeout(700)]);
    result.messaging.api = await Promise.all([a.evaluate(async () => (await (await fetch('/api/messages/conversations')).json())), b.evaluate(async () => (await (await fetch('/api/messages/conversations')).json()))]);
    const conversationA = a.getByRole('button', { name: /B Test Member/ }).first();
    const conversationB = b.getByRole('button', { name: /A Test Member/ }).first();
    result.messaging.conversationRows = [await conversationA.count(), await conversationB.count()];
    result.messaging.bodyA = (await a.locator('body').innerText()).slice(0, 700);
    result.messaging.bodyB = (await b.locator('body').innerText()).slice(0, 700);
    result.messaging.buttonsB = await b.locator('button').evaluateAll((buttons) => buttons.map((button) => ({ aria: button.getAttribute('aria-label'), text: (button.textContent || '').trim() })).filter((item) => item.aria || item.text).slice(0, 30));
    if (await conversationA.count()) await conversationA.click({ timeout: 5_000 });
    if (await conversationB.count()) await conversationB.click({ timeout: 5_000 });

    const composerA = a.getByPlaceholder(/Nhập tin nhắn|Type a message/i);
    const composerB = b.getByPlaceholder(/Nhập tin nhắn|Type a message/i);
    result.messaging.composers = [await composerA.count(), await composerB.count()];
    if (await composerA.count() && await composerB.count()) {
      await composerA.fill('QA V0.5 message A');
      await composerA.press('Enter');
      await b.getByText('QA V0.5 message A', { exact: true }).last().waitFor({ timeout: 10_000 });
      result.messaging.aToB = true;
      await composerB.fill('QA V0.5 message B');
      await composerB.press('Enter');
      await a.getByText('QA V0.5 message B', { exact: true }).last().waitFor({ timeout: 10_000 });
      result.messaging.bToA = true;

      // Paste a real PNG from the clipboard, then send it through the existing attachment flow.
      const onePixelPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      await a.evaluate(async (base64) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
      }, onePixelPng);
      await composerA.click();
      await composerA.press('Control+V');
      result.messaging.pastePreview = await a.getByText('Sẵn sàng gửi').count() > 0;
      if (result.messaging.pastePreview) {
        await a.getByRole('button', { name: 'Gửi' }).click();
        await b.locator('img[src*="/api/messages/attachments/"]').last().waitFor({ timeout: 10_000 });
        result.messaging.pasteImageDelivered = true;
      }

      // Move B to another route (the navbar Messenger SSE remains active) and
      // verify the grouped unread badge updates without an open conversation.
      await b.goto(`${baseURL}/`);
      // Let the old MessagesWorkspace hub subscription close before sending;
      // otherwise its previous active conversation can mark the incoming item read.
      await b.waitForTimeout(2_000);
      await composerA.fill('QA unread realtime');
      await composerA.press('Enter');
      const messageNav = b.locator('button[aria-label^="Tin nhắn"]');
      await messageNav.first().waitFor({ timeout: 10_000 });
      let aria = await messageNav.first().getAttribute('aria-label');
      for (let i = 0; i < 10 && !(aria && /1 cuộc trò chuyện chưa đọc|1 unread conversation/.test(aria)); i += 1) {
        await b.waitForTimeout(300);
        aria = await messageNav.first().getAttribute('aria-label');
      }
      result.messaging.unreadAria = aria;
      result.messaging.unreadRealtime = Boolean(aria && /1 cuộc trò chuyện chưa đọc|1 unread conversation/.test(aria));
      await messageNav.first().click();
      const soundToggle = b.getByRole('button', { name: /Tắt âm thanh|Mute sound|Bật âm thanh|Enable sound/ });
      if (await soundToggle.count()) {
        await soundToggle.click();
        const soundSetting = await b.evaluate(() => window.localStorage.getItem('theliems:messenger-sound-enabled'));
        result.messaging.soundPreferencePersisted = soundSetting === 'on' || soundSetting === 'off';
      }
    }

    // Reply action and quoted preview.
    const reply = a.getByRole('button', { name: /Trả lời|Reply/i }).last();
    result.reply.actionVisible = await reply.count() > 0;
    if (result.reply.actionVisible) {
      await reply.click();
      result.reply.previewVisible = await a.getByText(/QA V0\.5 message B/).count() > 0;
    }

    // Per-user hide must only affect A's list.
    const hide = a.getByRole('button', { name: /Ẩn cuộc trò chuyện|Hide conversation/i });
    result.hide.actionVisible = await hide.count() > 0;
    if (result.hide.actionVisible) {
      await hide.click();
      const dialog = a.getByRole('button', { name: /Ẩn|Hide/i }).last();
      if (await dialog.count()) await dialog.click();
      await a.reload();
      await b.reload();
      const [afterA, afterB] = await Promise.all([
        a.evaluate(async () => (await (await fetch('/api/messages/conversations')).json()).conversations),
        b.evaluate(async () => (await (await fetch('/api/messages/conversations')).json()).conversations),
      ]);
      result.hide.hiddenForA = !afterA.some((conversation) => conversation.peer?.id === users.b.id);
      result.hide.visibleForB = afterB.some((conversation) => conversation.peer?.id === users.a.id);
    }

    // Validate no page-level vertical overflow in the workspace at desktop/mobile.
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await a.setViewportSize(viewport);
      await a.goto(`${baseURL}/messages`);
      result.responsive[`${viewport.width}x${viewport.height}`] = await a.evaluate(() => ({
        documentOverflow: document.documentElement.scrollHeight <= window.innerHeight + 1,
        bodyOverflow: document.body.scrollHeight <= window.innerHeight + 1,
      }));
    }
  } catch (error) {
    result.errors.push(String(error && error.message || error).split('\n')[0]);
  } finally {
    await aContext.close();
    await bContext.close();
    await browser.close();
  }
  console.log(JSON.stringify(result));
  if (result.errors.length || !result.login.a || !result.login.b) process.exitCode = 1;
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
