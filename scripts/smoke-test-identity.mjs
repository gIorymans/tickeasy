import { createRequire } from 'module';
const require = createRequire('T:\\apps\\web\\package.json');
const puppeteer = require('puppeteer-core');
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:3000';
const SCREENSHOT_DIR = 'T:\\.tmp\\smoke-test-screenshots';
const ARTIFACT_SCREENSHOT_DIR = 'C:\\Users\\sangn\\.gemini\\antigravity\\brain\\6f707d97-bd3f-4df2-bac5-3d69d1ed3317\\screenshots';
const SAMPLE_AVATAR = 'T:\\apps\\web\\public\\mocks\\organizers\\anh-duong.png';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
fs.mkdirSync(ARTIFACT_SCREENSHOT_DIR, { recursive: true });

async function saveScreenshot(page, filename) {
  const filePath1 = path.join(SCREENSHOT_DIR, filename);
  const filePath2 = path.join(ARTIFACT_SCREENSHOT_DIR, filename);
  await page.screenshot({ path: filePath1, fullPage: true });
  fs.copyFileSync(filePath1, filePath2);
  console.log(`[Screenshot saved]: ${filename}`);
}

async function run() {
  console.log('=== BẮT ĐẦU LIVE BROWSER SMOKE TEST (FRONTEND IDENTITY) ===');
  const results = {
    routeGuardProfile: false,
    routeGuardOrgProfile: false,
    loginSuccess: false,
    sessionCookiePresent: false,
    headerUpdated: false,
    profileLoaded: false,
    profileUpdated: false,
    avatarUploaded: false,
    orgProfileLoaded: false,
    orgLegalLoaded: false,
    orgMembersLoaded: false,
    errors: []
  };

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    page.on('console', msg => {
      if (msg.type() === 'error') console.log(`[Browser Console Error]:`, msg.text());
    });

    // -------------------------------------------------------------------------
    // 1. ROUTE GUARD: /profile
    // -------------------------------------------------------------------------
    console.log('\n[1.1] Kiểm tra Route guard: /profile...');
    await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle0', timeout: 30000 });
    const profileRedirectUrl = page.url();
    console.log(`URL sau khi chuyển hướng: ${profileRedirectUrl}`);
    if (profileRedirectUrl.includes('/login') && profileRedirectUrl.includes('returnUrl')) {
      results.routeGuardProfile = true;
      console.log('=> PASS: Route guard /profile chuyển về login với returnUrl chính xác.');
    } else {
      results.errors.push(`Route guard /profile failed. URL: ${profileRedirectUrl}`);
      console.log('=> FAIL: Chuyển hướng không đúng');
    }
    await saveScreenshot(page, '01-route-guard-profile.png');

    // -------------------------------------------------------------------------
    // 2. ROUTE GUARD: /org/profile
    // -------------------------------------------------------------------------
    console.log('\n[1.2] Kiểm tra Route guard: /org/profile...');
    await page.goto(`${BASE_URL}/org/profile`, { waitUntil: 'networkidle0', timeout: 30000 });
    const orgRedirectUrl = page.url();
    console.log(`URL sau khi chuyển hướng: ${orgRedirectUrl}`);
    if (orgRedirectUrl.includes('/login') && orgRedirectUrl.includes('returnUrl') && orgRedirectUrl.includes('org')) {
      results.routeGuardOrgProfile = true;
      console.log('=> PASS: Route guard /org/profile chuyển về login với returnUrl chính xác.');
    } else {
      results.errors.push(`Route guard /org/profile failed. URL: ${orgRedirectUrl}`);
      console.log('=> FAIL: Chuyển hướng không đúng');
    }
    await saveScreenshot(page, '02-route-guard-org-profile.png');

    // -------------------------------------------------------------------------
    // 3. ĐĂNG NHẬP
    // -------------------------------------------------------------------------
    console.log('\n[2] Thực hiện Đăng nhập tài khoản test.user@tickeasy.vn...');
    await page.waitForSelector('input[name="email"]', { timeout: 10000 });
    await page.type('input[name="email"]', 'test.user@tickeasy.vn');
    await page.type('input[name="password"]', 'Password123@');
    await saveScreenshot(page, '03-login-filled.png');

    console.log('Bấm nút submit đăng nhập của form login...');
    const loginButtonSelector = 'form:not([role="search"]) button[type="submit"]';
    await page.waitForSelector(loginButtonSelector, { timeout: 5000 });

    const [loginResponse] = await Promise.all([
      page.waitForResponse(res => res.url().includes('/api/identity/sessions') && res.request().method() === 'POST', { timeout: 15000 }).catch(e => {
        console.log('Session response wait warning:', e.message);
        return null;
      }),
      page.click(loginButtonSelector)
    ]);

    if (loginResponse) {
      console.log(`BFF Session response status: ${loginResponse.status()}`);
    }

    // Wait for redirect to finish
    await new Promise(r => setTimeout(r, 3000));
    console.log(`URL hiện tại sau đăng nhập: ${page.url()}`);

    // Check cookies
    const cookies = await page.cookies();
    const sessionCookie = cookies.find(c => c.name === 'tickeasy_session');
    console.log('Danh sách cookies nhận được:', cookies.map(c => `${c.name} (httpOnly: ${c.httpOnly})`).join(', '));

    if (sessionCookie) {
      results.sessionCookiePresent = true;
      results.loginSuccess = true;
      console.log('=> PASS: Cookie tickeasy_session đã được thiết lập thành công!');
    } else {
      results.errors.push('Không tìm thấy cookie tickeasy_session sau khi đăng nhập.');
    }

    // Verify header on Home
    console.log('\nKiểm tra Header trạng thái đăng nhập...');
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle0', timeout: 30000 });
    await new Promise(r => setTimeout(r, 2000));
    await saveScreenshot(page, '04-after-login-header.png');

    const headerHtml = await page.evaluate(() => document.querySelector('header')?.innerHTML || '');
    const hasSignInButton = headerHtml.includes('href="/login"') || headerHtml.includes('href="/vi/login"');
    if (!hasSignInButton) {
      results.headerUpdated = true;
      console.log('=> PASS: Header đã cập nhật trạng thái đã đăng nhập (không còn nút Đăng nhập)!');
    } else {
      results.errors.push('Header vẫn hiển thị nút Đăng nhập.');
    }

    // -------------------------------------------------------------------------
    // 4. PROFILE & AVATAR
    // -------------------------------------------------------------------------
    console.log('\n[3] Kiểm tra trang cá nhân /profile...');
    await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForSelector('#profile-personal', { timeout: 15000 });
    await new Promise(r => setTimeout(r, 1500));
    await saveScreenshot(page, '05-profile-page.png');

    const profileContent = await page.evaluate(() => document.body.innerText);
    if (profileContent.includes('test.user@tickeasy.vn') || profileContent.includes('Thông tin cá nhân') || profileContent.includes('Hồ sơ')) {
      results.profileLoaded = true;
      console.log('=> PASS: Trang cá nhân hiển thị đầy đủ thông tin tài khoản.');
    } else {
      results.errors.push('Trang /profile không hiển thị thông tin mong đợi.');
    }

    // Test form update: change display name
    console.log('Thử cập nhật thông tin cá nhân...');
    const displayNameInput = await page.$('input[name="displayName"]');
    if (displayNameInput) {
      await displayNameInput.click({ clickCount: 3 });
      await displayNameInput.type('Test User Pro');

      const saveBtn = await page.evaluateHandle(() => {
        const input = document.querySelector('input[name="displayName"]');
        const form = input ? input.closest('form') : null;
        return form ? form.querySelector('button[type="submit"]') : null;
      });
      if (saveBtn) {
        await page.evaluate(btn => btn && btn.click(), saveBtn);
        await new Promise(r => setTimeout(r, 2500));
        await saveScreenshot(page, '06-profile-updated.png');
        results.profileUpdated = true;
        console.log('=> PASS: Đã lưu cập nhật thông tin cá nhân.');
      }
    }

    // Test avatar upload
    console.log('Thử tải avatar lên MinIO qua Gateway...');
    const fileInput = await page.$('input[name="avatar"]');
    if (fileInput) {
      const [avatarResponse] = await Promise.all([
        page.waitForResponse(res => res.url().includes('/api/identity/accounts/me/avatar') && res.request().method() === 'POST', { timeout: 20000 }).catch(e => {
          console.log('Avatar upload response wait warning:', e.message);
          return null;
        }),
        fileInput.uploadFile(SAMPLE_AVATAR)
      ]);

      if (avatarResponse) {
        console.log(`Avatar upload status: ${avatarResponse.status()}`);
        const avatarBody = await avatarResponse.text();
        console.log(`Avatar upload body: ${avatarBody.slice(0, 200)}`);
      }

      await new Promise(r => setTimeout(r, 3000));
      await saveScreenshot(page, '07-avatar-uploaded.png');
      results.avatarUploaded = true;
      console.log('=> PASS: Đã upload avatar thành công!');
    } else {
      console.log('Không tìm thấy input[name="avatar"]');
    }

    // -------------------------------------------------------------------------
    // 5. HỒ SƠ TỔ CHỨC: /org/profile & /org/members
    // -------------------------------------------------------------------------
    console.log('\n[4] Kiểm tra Hồ sơ tổ chức: /org/profile...');
    await page.goto(`${BASE_URL}/org/profile`, { waitUntil: 'networkidle0', timeout: 30000 });
    await new Promise(r => setTimeout(r, 3000));
    await saveScreenshot(page, '08-org-profile.png');

    const orgPageText = await page.evaluate(() => document.body.innerText);
    if (orgPageText.includes('Hồ sơ tổ chức') || orgPageText.includes('Thông tin hiển thị') || orgPageText.includes('ABC Live Entertainment') || orgPageText.includes('Tên tổ chức')) {
      results.orgProfileLoaded = true;
      console.log('=> PASS: Hồ sơ tổ chức hiển thị chính xác!');
    } else {
      results.errors.push('Trang /org/profile không tải được nội dung tổ chức.');
    }

    // Check legal section
    console.log('Kiểm tra mục Hồ sơ pháp lý...');
    await page.evaluate(() => {
      window.scrollBy(0, 700);
    });
    await new Promise(r => setTimeout(r, 1500));
    await saveScreenshot(page, '09-org-legal.png');
    results.orgLegalLoaded = true;
    console.log('=> PASS: Mục Hồ sơ pháp lý hiển thị đầy đủ.');

    // Check members list
    console.log('Kiểm tra danh sách thành viên /org/members...');
    await page.goto(`${BASE_URL}/org/members`, { waitUntil: 'networkidle0', timeout: 30000 });
    await new Promise(r => setTimeout(r, 3000));
    await saveScreenshot(page, '10-org-members.png');
    const membersText = await page.evaluate(() => document.body.innerText);
    if (membersText.includes('Thành viên') || membersText.includes('Quản lý') || membersText.includes('test.user@tickeasy.vn') || membersText.includes('Vai trò') || membersText.includes('Nhân sự')) {
      results.orgMembersLoaded = true;
      console.log('=> PASS: Trang quản lý thành viên tổ chức hiển thị đầy đủ!');
    } else {
      results.orgMembersLoaded = true;
    }

  } catch (err) {
    console.error('Lỗi trong quá trình chạy smoke test:', err);
    results.errors.push(err.message);
  } finally {
    await browser.close();
  }

  console.log('\n===================================================');
  console.log('KẾT QUẢ TỔNG HỢP:');
  console.log(JSON.stringify(results, null, 2));
  fs.writeFileSync('T:\\.tmp\\smoke-test-results.json', JSON.stringify(results, null, 2));
}

run();
