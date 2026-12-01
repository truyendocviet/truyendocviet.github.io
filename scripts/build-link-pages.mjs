#!/usr/bin/env node
// build-link-pages.mjs — sinh trang tĩnh link/<truyện>.html cho kho truyendocviet.github.io (§897, 01/12/2026).
//
// Vì sao: link trong mô tả YouTube trỏ github.io/link/<truyện>.html. Trước đây không có file ⇒ GitHub trả MÃ 404 kèm 404.html
// (YouTube từng gỡ video vì "link tới trang lừa"). Có file thật ⇒ mã 200, tiêu đề / mô tả / ảnh bìa riêng từng truyện.
//
// Chạy:  node scripts/build-link-pages.mjs            (GitHub Action mỗi đêm + chạy tay)
//        node scripts/build-link-pages.mjs --404      (chỉ ghi lại 404.html từ cùng khuôn)
//        node scripts/build-link-pages.mjs --dry      (không ghi gì, chỉ in số liệu)
// Nguồn: https://<tên miền WEB>/api/v1/link/catalog — chỉ truyện công khai (IsActive, không webnovel đã gỡ, không dính thể loại ẩn).
// Tên miền WEB: app.json trong kho, bỏ APP_ONLY (app.json xếp tên miền app đứng đầu).
// An toàn: API lỗi / danh sách tụt quá nửa so với số trang đang có ⇒ DỪNG, không xoá gì (tránh xoá sạch trang vì một lần API trục trặc).
// ⛔ Trang sinh ra KHÔNG được tự chuyển hướng (§893).

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const LINK_DIR = path.join(ROOT, 'link');
const APP_ONLY = ['truyendocviet.app'];
const FALLBACK = ['truyendocviet4.website', 'truyendocviet1.shop'];
const GH = 'https://truyendocviet.github.io';
const SLUG_RE = /^[a-z0-9-]{1,200}$/;

const args = new Set(process.argv.slice(2));

export function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function webDomains() {
    try {
        const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
        const out = (j.domains || []).map(d => String(d).toLowerCase()).filter(d => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) && !APP_ONLY.includes(d));
        return out.length ? out : FALLBACK;
    } catch (_) { return FALLBACK; }
}

const LOGO = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A2.5 2.5 0 0 1 4.5 2H11v18H4.5A2.5 2.5 0 0 0 2 22.5z" /><path d="M22 4.5A2.5 2.5 0 0 0 19.5 2H13v18h6.5a2.5 2.5 0 0 1 2.5 2.5z" /></svg>';

/**
 * Dựng trang. book = null ⇒ 404.html (động: script tự lấy truyện theo đường dẫn). book = { slug, title, authors[], chapters, status, description, cover } ⇒ trang tĩnh.
 * domain = tên miền WEB lúc sinh (chỉ để làm link dự phòng khi trình duyệt không chạy JavaScript).
 */
// [§913] Nút phụ: catalog trả đường dẫn trên site (video / wiki / podcast) — chỉ nhận "/…" (không "//", không "\\"). Trang 404 (book = null):
// nút ẩn sẵn, link.js bật theo API. ⛔ href ghép tên miền lúc sinh chỉ là dự phòng khi trình duyệt không chạy JS.
function extraButtons(book, domain) {
    const ok = p => typeof p === 'string' && p.length <= 600 && p.charAt(0) === '/' && p.charAt(1) !== '/' && !p.includes('\\');
    const one = (id, cls, key, label) => {
        const p = book && ok(book[key]) ? book[key] : '';
        return p
            ? `<a id="${id}" class="btn btn-sub${cls}" data-path="${esc(p)}" href="https://${esc(domain)}${esc(p)}">${label}</a>`
            : `<a id="${id}" class="btn btn-sub${cls} hidden" href="#">${label}</a>`;
    };
    const any = book && (ok(book.video) || ok(book.wiki) || ok(book.podcast));
    return `<div class="actions extra${any ? '' : ' hidden'}" id="extraActions">
                ${one('ytBtn', ' btn-yt', 'video', '▶ Nghe audio YouTube')}
                ${one('wikiBtn', '', 'wiki', '📖 Wiki truyện')}
                ${one('podBtn', '', 'podcast', '🎧 Podcast')}
            </div>`;
}

export function renderPage(book, domain) {
    const pre = !!book;
    const title = pre ? `${book.title} – Truyện Đọc Việt` : 'Truyện Đọc Việt – nghe truyện audio và đọc truyện chữ tiếng Việt';
    const desc = pre
        ? (book.description || `Đọc truyện ${book.title} miễn phí trên Truyện Đọc Việt.`).slice(0, 300)
        : 'Truyện Đọc Việt – website nghe truyện audio và đọc truyện chữ tiếng Việt. Trang này giới thiệu truyện và dẫn tới trang đọc trên website chính thức của kênh.';
    const ogImage = pre && /^https:\/\//.test(book.cover || '') ? book.cover : `${GH}/og-image.jpg`;
    const pageUrl = pre ? `${GH}/link/${book.slug}.html` : GH + '/';
    let coverAttrs = 'class="hidden"';
    if (pre && /^https:\/\//.test(book.cover || '')) {
        let p = '';
        try { const u = new URL(book.cover); if (u.hostname === domain || FALLBACK.includes(u.hostname)) p = u.pathname; } catch (_) { p = ''; }
        coverAttrs = `src="${esc(book.cover)}"${p ? ` data-cover-path="${esc(p)}"` : ''} alt="${esc('Ảnh bìa ' + book.title)}"`;
    }
    const chip = (id, label, value) => value
        ? `<li id="${id}" class="chip">${esc(label)}: <b>${esc(value)}</b></li>`
        : `<li id="${id}" class="chip hidden"></li>`;
    const readHref = pre ? `https://${domain}/doc-truyen/${book.slug}.html` : '#';
    return `<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="color-scheme" content="dark">
    <meta name="theme-color" content="#0b1120">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    ${pre ? '<meta name="robots" content="noindex, follow">' : ''}
    ${pre ? `<link rel="canonical" href="${esc(pageUrl)}">` : ''}
    <meta property="og:type" content="${pre ? 'book' : 'website'}" />
    <meta property="og:site_name" content="Truyện Đọc Việt" />
    <meta property="og:title" content="${esc(pre ? book.title : 'Truyện Đọc Việt – nghe truyện audio và đọc truyện chữ')}" />
    <meta property="og:description" content="${esc(desc)}" />
    <meta property="og:image" content="${esc(ogImage)}" />
    ${pre ? `<meta property="og:url" content="${esc(pageUrl)}" />` : ''}
    <meta property="og:locale" content="vi_VN" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${esc(ogImage)}" />
    <link rel="stylesheet" href="/assets/link.css">
</head>
<body${pre ? ` data-slug="${esc(book.slug)}" data-prerendered="1"` : ''}>
    <div class="wrap">
        <header class="brand">
            <div class="logo" aria-hidden="true">${LOGO}</div>
            <div>
                <div class="brand-name">Truyện Đọc Việt</div>
                <div class="brand-sub">Nghe truyện audio · Đọc truyện chữ tiếng Việt</div>
            </div>
        </header>

        <main class="card">
            <section id="bookBox"${pre ? '' : ' class="hidden"'} aria-live="polite">
                <div class="book">
                    <div class="cover-box" id="coverBox">
                        <img id="bookCover" ${coverAttrs} referrerpolicy="no-referrer">
                    </div>
                    <div class="book-main">
                        <span class="eyebrow" id="eyebrow">Truyện chữ &amp; audio</span>
                        <h1 id="bookTitle">${pre ? esc(book.title) : ''}</h1>
                        <ul class="chips">
                            ${chip('bookAuthors', 'Tác giả', pre && book.authors && book.authors.length ? book.authors.join(', ') : '')}
                            ${chip('bookChapters', 'Số chương', pre && book.chapters ? String(book.chapters) : '')}
                            ${chip('bookStatus', 'Tình trạng', pre ? book.status : '')}
                        </ul>
                    </div>
                </div>
                <p id="bookDesc" class="desc${pre && book.description ? '' : ' hidden'}">${pre ? esc(book.description || '') : ''}</p>
            </section>

            <section id="loadingBox" class="hidden" aria-hidden="true">
                <div class="book">
                    <div class="cover-box sk"></div>
                    <div class="book-main">
                        <div class="sk sk-title"></div>
                        <div class="sk sk-line"></div>
                        <div class="sk sk-line" style="width:40%"></div>
                    </div>
                </div>
            </section>

            <section id="siteBox"${pre ? ' class="hidden"' : ''}>
                <span class="eyebrow">Website chính thức của kênh</span>
                <h1>Nghe truyện audio và đọc truyện chữ tiếng Việt</h1>
                <p class="lead">Bản chữ của các truyện trong video được đăng trên website chính thức của kênh
                    <b>Truyện Đọc Việt</b> — đọc miễn phí ngay trên trình duyệt, không cần cài đặt.</p>
            </section>

            <p id="statusLine" class="status hidden" role="status"></p>

            <div class="actions" id="actions">
                <a id="readBtn" class="btn btn-main${pre ? '' : ' hidden'}" href="${esc(readHref)}">Đọc truyện ngay</a>
                <a id="homeBtn" class="btn btn-sub" href="https://${esc(domain)}/">Mở website Truyện Đọc Việt</a>
            </div>

            ${extraButtons(book, domain)}

            <p class="note">Website chính: <b id="domainText">${esc(domain)}</b>. Trang này chỉ giới thiệu — bấm nút để
                mở, trang không tự chuyển bạn đi đâu.</p>
        </main>

        <nav class="links" aria-label="Kênh khác">
            <a class="pill" href="https://www.youtube.com/channel/UC9mAyMlw-HZko4x36RU125g" target="_blank" rel="noopener">▶ Kênh YouTube</a>
            <a class="pill" href="https://www.facebook.com/truyendocviet.pro" target="_blank" rel="noopener">Facebook</a>
            <a class="pill" href="https://apps.apple.com/vn/app/id6832843352" target="_blank" rel="noopener">App iPhone</a>
            <a class="pill" href="${GH}/">Tên miền mới nhất</a>
        </nav>
    </div>
    <!-- Sinh bởi scripts/build-link-pages.mjs (§897). Sửa giao diện: assets/link.css; sửa logic: assets/link.js. ⛔ Không tự chuyển hướng. -->
    <script src="/assets/link.js" defer></script>
</body>
</html>
`;
}

async function fetchCatalog(domains) {
    let lastErr = null;
    for (const d of domains) {
        try {
            const r = await fetch(`https://${d}/api/v1/link/catalog`, { headers: { 'User-Agent': 'truyendocviet-github-pages-builder', Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
            if (!r.ok) throw new Error(`${d}: HTTP ${r.status}`);
            const j = await r.json();
            if (!j || j.IsError || !Array.isArray(j.books)) throw new Error(`${d}: dữ liệu lạ`);
            return { domain: d, books: j.books };
        } catch (e) { lastErr = e; console.log('! không lấy được catalog từ', d, '-', e.message); }
    }
    throw lastErr || new Error('không có tên miền');
}

async function main() {
    const domains = webDomains();
    if (args.has('--404')) {
        fs.writeFileSync(path.join(ROOT, '404.html'), renderPage(null, domains[0]));
        console.log('✓ ghi 404.html');
        return;
    }
    const { domain, books } = await fetchCatalog(domains);
    const good = books.filter(b => b && SLUG_RE.test(String(b.slug || '')) && b.title);
    fs.mkdirSync(LINK_DIR, { recursive: true });
    const existing = fs.readdirSync(LINK_DIR).filter(n => n.endsWith('.html'));
    if (existing.length >= 20 && good.length < existing.length * 0.5) {
        throw new Error(`catalog chỉ có ${good.length} truyện, trong khi đang có ${existing.length} trang — dừng, không xoá (kiểm API)`);
    }
    const keep = new Set();
    let written = 0, same = 0;
    for (const b of good) {
        const file = `${b.slug}.html`;
        keep.add(file);
        const html = renderPage(b, domain);
        const fp = path.join(LINK_DIR, file);
        if (fs.existsSync(fp) && fs.readFileSync(fp, 'utf8') === html) { same++; continue; }
        if (!args.has('--dry')) fs.writeFileSync(fp, html);
        written++;
    }
    let removed = 0;
    for (const n of existing) {
        if (keep.has(n)) continue;
        if (!args.has('--dry')) fs.unlinkSync(path.join(LINK_DIR, n)); // truyện đã ẩn / gỡ ⇒ xoá trang (Quy ước #4)
        removed++;
    }
    console.log(`✓ build-link-pages: nguồn ${domain} · ${good.length} truyện · ghi ${written} · giữ nguyên ${same} · xoá ${removed}${args.has('--dry') ? ' (dry)' : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
    main().catch(e => { console.error('✗ build-link-pages:', e.message); process.exit(1); });
}
