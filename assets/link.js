/*
 * Truyện Đọc Việt — logic chung cho trang GitHub Pages (§893 · §894 · §897, 01/12/2026).
 *
 *  - Trang tĩnh  link/<truyện>.html  (GitHub Action sinh mỗi đêm, mã 200): <body data-slug="…" data-prerendered="1">, nội dung truyện có sẵn.
 *    Script chỉ: đặt link nút theo tên miền WEB đang dùng, hỏi API xem truyện còn hiện không (ẩn ⇒ giấu nội dung — Quy ước #4).
 *  - 404.html (mọi đường không có file, kể cả /link/<truyện>.html của truyện chưa có trang tĩnh): lấy slug từ đường dẫn, hỏi API rồi hiện.
 *  - ?tap=<SeoUrl tập>  ⇒ nút chính "Nghe tập này" (link audio từng tập trong mô tả YouTube).
 *
 *  Tên miền: /app.json (cùng kho, có chữ ký — dành cho app) xếp tên miền APP đứng đầu ⇒ bỏ APP_ONLY, lấy tên miền WEB còn lại theo thứ tự.
 *  ⛔ KHÔNG tự chuyển hướng (location.replace / location.href= / meta refresh) — YouTube gỡ video vì đúng việc này (§893).
 *  ⛔ Không innerHTML với dữ liệu API; không RegExp lookbehind (Safari cũ).
 */
(function () {
    var APP_ONLY = ['truyendocviet.app'];
    var FALLBACK = ['truyendocviet4.website', 'truyendocviet1.shop'];

    var $ = function (id) { return document.getElementById(id); };
    var show = function (el, on) { if (el) el.classList.toggle('hidden', !on); };
    var setText = function (id, text) { var el = $(id); if (!el) return; el.textContent = text || ''; show(el, !!text); };
    var isHttps = function (u) { return typeof u === 'string' && u.indexOf('https://') === 0; };

    var body = document.body;
    var prerendered = body.getAttribute('data-prerendered') === '1';
    var slug = body.getAttribute('data-slug') || '';
    if (!slug) {
        var m = window.location.pathname.match(/^\/link\/([^\/?#]+?)(?:\.html)?$/);
        if (m) { try { slug = decodeURIComponent(m[1]); } catch (e) { slug = m[1]; } }
    }
    if (slug && !/^[a-z0-9-]{1,200}$/i.test(slug)) slug = '';

    var tap = '';
    try { tap = (new URLSearchParams(window.location.search).get('tap') || '').toLowerCase().replace(/\.html$/, ''); } catch (e) { tap = ''; }
    if (!/^[a-z0-9-]{1,200}$/.test(tap)) tap = '';

    function webDomains(list) {
        var out = [];
        (Array.isArray(list) ? list : []).forEach(function (d) {
            if (typeof d !== 'string') return;
            d = d.toLowerCase();
            if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return;
            if (APP_ONLY.indexOf(d) !== -1 || out.indexOf(d) !== -1) return;
            out.push(d);
        });
        return out.length ? out : FALLBACK.slice();
    }

    function getDomains() {
        return fetch('/app.json', { cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) { return webDomains(j && j.domains); })
            .catch(function () { return FALLBACK.slice(); });
    }

    function fetchInfo(domains, i) {
        if (i >= domains.length) return Promise.resolve(null);
        var api = 'https://' + domains[i] + '/api/v1/link?info=1&slug=' + encodeURIComponent(slug) + (tap ? '&tap=' + encodeURIComponent(tap) : '');
        return fetch(api, { mode: 'cors', cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error('status ' + r.status); return r.json(); })
            .then(function (data) { return { data: data, domain: domains[i] }; })
            .catch(function () { return fetchInfo(domains, i + 1); });
    }

    // [§913] Nút phụ: Nghe audio YouTube (trang video trên web) / Wiki truyện / Podcast. Trang tĩnh: data-path (đường dẫn trên site, script sinh
    // trang ghi sẵn) ⇒ ghép tên miền web đang dùng. Trang 404 động: lấy link tuyệt đối từ API (data.links). Không có ⇒ nút ẩn.
    var EXTRA = [['ytBtn', 'video'], ['wikiBtn', 'wiki'], ['podBtn', 'podcast']];
    var safePath = function (p) { return typeof p === 'string' && p.charAt(0) === '/' && p.charAt(1) !== '/' && p.indexOf('\\') === -1; };
    function refreshExtraBox() {
        var any = false;
        EXTRA.forEach(function (e) { var el = $(e[0]); if (el && !el.classList.contains('hidden')) any = true; });
        show($('extraActions'), any);
    }
    function applyExtraPaths(domain) {
        EXTRA.forEach(function (e) {
            var el = $(e[0]); if (!el) return;
            var p = el.getAttribute('data-path');
            if (safePath(p)) { el.href = 'https://' + domain + p; show(el, true); }
        });
        refreshExtraBox();
    }
    function setExtras(links) {
        if (!links) return;
        EXTRA.forEach(function (e) {
            var el = $(e[0]); var u = links[e[1]];
            if (el && isHttps(u)) { el.href = u; show(el, true); }
        });
        refreshExtraBox();
    }

    function setDomain(domain) {
        var home = $('homeBtn');
        if (home && !(slug && home.getAttribute('data-role') === 'book')) home.href = 'https://' + domain + '/';
        var t = $('domainText'); if (t) t.textContent = domain;
        applyExtraPaths(domain);
    }

    // Nút: có tập ⇒ [Nghe tập này] [Xem truyện]; không ⇒ [Đọc truyện ngay] [Mở website]
    function setButtons(domain, bookUrl, tapUrl) {
        var read = $('readBtn'), home = $('homeBtn');
        if (!read || !home) return;
        if (tap) {
            read.href = tapUrl || ('https://' + domain + '/doc-truyen/' + slug + '/' + tap + '.html');
            read.textContent = 'Nghe tập này';
            home.href = bookUrl || ('https://' + domain + '/doc-truyen/' + slug + '.html');
            home.textContent = 'Xem truyện';
            home.setAttribute('data-role', 'book');
        } else {
            read.href = bookUrl || ('https://' + domain + '/doc-truyen/' + slug + '.html');
            read.textContent = 'Đọc truyện ngay';
            home.href = 'https://' + domain + '/';
            home.textContent = 'Mở website Truyện Đọc Việt';
        }
        show(read, true);
    }

    // Ảnh bìa lưu theo đường dẫn trên site (data-cover-path) ⇒ nạp từ tên miền đang dùng (tên miền cũ bị chặn thì ảnh vẫn hiện).
    function fixCover(domain) {
        var img = $('bookCover');
        if (!img) return;
        var p = img.getAttribute('data-cover-path');
        if (p && p.charAt(0) === '/' && p.charAt(1) !== '/') img.src = 'https://' + domain + p;
    }

    function renderBook(b) {
        document.title = b.title + ' – Truyện Đọc Việt';
        setText('bookTitle', b.title);
        setText('bookDesc', b.description || '');
        var chip = function (id, label, value) {
            var el = $(id); if (!el) return;
            el.textContent = '';
            if (!value) { show(el, false); return; }
            el.appendChild(document.createTextNode(label + ': '));
            var strong = document.createElement('b'); strong.textContent = value; el.appendChild(strong);
            show(el, true);
        };
        chip('bookAuthors', 'Tác giả', b.authors && b.authors.length ? b.authors.join(', ') : '');
        chip('bookChapters', 'Số chương', b.chapters ? String(b.chapters) : '');
        chip('bookStatus', 'Tình trạng', b.status || '');
        if (isHttps(b.cover)) {
            var img = $('bookCover');
            img.onerror = function () { show(img, false); };
            img.removeAttribute('data-cover-path');
            img.src = b.cover;
            img.alt = 'Ảnh bìa ' + b.title;
            show(img, true);
        }
        show($('bookBox'), true);
    }

    function notFound() {
        show($('bookBox'), false);
        show($('loadingBox'), false);
        show($('siteBox'), true);
        show($('readBtn'), false);
        EXTRA.forEach(function (e) { show($(e[0]), false); }); refreshExtraBox();
        setText('statusLine', 'Không tìm thấy truyện này trên website. Bạn có thể mở website để tìm truyện khác.');
        var a = $('actions'); if (a) a.classList.add('one');
        var home = $('homeBtn'); if (home) { home.removeAttribute('data-role'); home.textContent = 'Mở website Truyện Đọc Việt'; }
    }

    if (slug && !prerendered) { show($('siteBox'), false); show($('loadingBox'), true); }
    if (slug && tap) { var eb = $('eyebrow'); if (eb) eb.textContent = 'Nghe audio từng tập'; }

    getDomains().then(function (domains) {
        setDomain(domains[0]);
        if (!slug) return;
        if (prerendered) { setButtons(domains[0], '', ''); fixCover(domains[0]); }

        fetchInfo(domains, 0).then(function (res) {
            show($('loadingBox'), false);
            var data = res && res.data;
            if (!res) {
                // Không hỏi được API (mạng / tên miền bị chặn): trang tĩnh giữ nội dung + nút dự phòng; 404 thì mời mở website.
                if (!prerendered) { show($('siteBox'), true); setButtons(domains[0], '', ''); }
                return;
            }
            if (!data || !data.found || !isHttps(data.url)) { notFound(); return; }
            setDomain(res.domain);
            fixCover(res.domain);
            setButtons(res.domain, data.url, isHttps(data.tapUrl) ? data.tapUrl : '');
            setExtras(data.links);
            if (!prerendered) {
                if (data.book && data.book.title) renderBook(data.book);
                else show($('siteBox'), true);
            }
        });
    });
})();
