<?php
// A product catalogue a sales executive shares with a client: photos, sizes and prices (the client's agreed
// price where one is saved). Same design as the receipt; prints in black with little ink.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sales.php';
require __DIR__ . '/lib/schema.php';
require __DIR__ . '/lib/receiptview.php';

header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');

$token = $_GET['t'] ?? '';
$c = null;
if (preg_match('/^[0-9a-f]{32}$/', $token) && cfg() !== false) {
    try {
        migrate();
        $c = q1('SELECT c.*, u.name AS exec_name, u.username AS exec_user, st.name AS store_name, st.address AS store_address, st.phone AS store_phone
                 FROM catalogs c LEFT JOIN users u ON u.id = c.exec_id LEFT JOIN stores st ON st.id = c.store_id WHERE c.token = ?', [$token]);
    } catch (Throwable $e) {
        $c = null;
    }
}
if (!$c) {
    http_response_code(404);
    exit('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FOMAXO</title>'
        . '<body style="font:16px system-ui,sans-serif;text-align:center;padding:60px 20px">This catalogue link is not valid. Please ask FOMAXO for a new one.</body>');
}

$e = function ($v) {
    return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
};
$items = json_decode($c['items'], true) ?: [];
$cards = '';
foreach ($items as $it) {
    $name = preg_replace('/^fomaxo\s+/i', '', $it['name']);
    $img = $it['image'] !== '' ? $it['image'] . (strpos($it['image'], '?') !== false ? '&' : '?') . 'w=360' : '';
    $cards .= '<article class="ci">' . ($img !== '' ? '<img src="' . $e($img) . '" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ph\'}))">' : '<span class="ph"></span>')
        . '<div class="cb"><b class="pn">' . $e($name) . '</b>' . ($it['family'] !== '' ? '<span class="pf">' . $e($it['family']) . '</span>' : '')
        . '<span class="sz">' . $e($it['variant']) . '</span><span class="pr">' . (!empty($it['was']) ? '<s>' . rc_money((int) $it['was']) . '</s> ' : '') . rc_money((int) $it['price']) . '</span>'
        . (!empty($it['client_price']) ? '<span class="yp">Your price</span>' : '') . '</div></article>';
}
$phone = trim((string) $c['phone']);
if (preg_match('/^\+91([6-9]\d{4})(\d{5})$/', $phone, $pm)) {
    $phone = '+91 ' . $pm[1] . ' ' . $pm[2];
}
$storeName = (string) $c['store_name'];
$storeLines = array_filter([$storeName && $storeName !== 'Main store' ? 'FOMAXO ' . $storeName : 'FOMAXO', $c['store_address'] ?: cfg('store_address'), $c['store_phone'] ?: cfg('store_phone'),
    $c['exec_name'] ? 'Sales executive: ' . $c['exec_name'] : ''], function ($x) { return trim((string) $x) !== ''; });
$url = cfg('base_url') . '/catalog.php?t=' . $c['token'];
$theme = in_array($_GET['theme'] ?? '', ['light', 'dark'], true) ? $_GET['theme'] : '';
$embed = !empty($_GET['embed']);
$cls = trim(($embed ? 'embed' : '') . ' qt');

echo '<!doctype html><html lang="en"' . ($theme ? ' data-theme="' . $theme . '"' : '') . ' class="' . $cls . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    . '<meta name="robots" content="noindex,nofollow"><title>FOMAXO Catalogue</title><link rel="icon" href="assets/favicon-32.png">'
    . '<style>' . rc_css() . catalog_css() . '</style></head><body>'
    . '<div class="bar"><button type="button" class="pdf" onclick="window.print()">Download PDF</button></div>'
    . '<main class="sheet">'
    . '<header class="hd"><svg class="em" viewBox="0 0 2507 2506" aria-hidden="true"><use href="#emblem"/></svg><svg class="wm" viewBox="0 0 3196 481" role="img" aria-label="FOMAXO"><use href="#wordmark"/></svg>'
    . '<p class="tg">Perfume &amp; Personal Care</p><h1><span>Catalogue</span></h1></header>'
    . '<section class="meta"><div><h2>Prepared for</h2><dl><dt>Name</dt><dd>' . $e($c['name'] !== '' ? $c['name'] : 'You') . '</dd>'
    . ($phone !== '' ? '<dt>Mobile</dt><dd dir="ltr">' . $e($phone) . '</dd>' : '') . '</dl></div>'
    . '<div class="rn"><h2>Products</h2><p class="no">' . count($items) . '</p><p class="dt"><span>Date</span> <bdi>' . $e(date('d/m/Y', strtotime($c['created_at']))) . '</bdi></p></div></section>'
    . ($c['note'] !== '' ? '<p class="cnote">' . $e($c['note']) . '</p>' : '')
    . '<section class="cg">' . $cards . '</section>'
    . '<section class="bt"><div class="lf"><h2>Store</h2><p class="ad">' . implode('<br>', array_map(function ($x) use ($e) { return '<bdi>' . $e($x) . '</bdi>'; }, $storeLines)) . '</p></div>'
    . '<div class="sm"><p class="ad">Prices may change. Your sales executive confirms the final price on your bill.</p></div></section>'
    . '<footer class="ft"><p class="ty">Reply on WhatsApp to order</p><p class="si">India</p><p class="si site" dir="ltr">fomaxo.in</p>'
    . '<div class="qr"><span class="qrc" data-url="' . $e($url) . '"></span><span>Scan to open this catalogue</span></div></footer>'
    . '</main><div class="wmk" aria-hidden="true"><svg viewBox="0 0 2507 2506"><use href="#emblem"/></svg></div>'
    . '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' . FX_SYMBOLS . '</svg>'
    . '<script src="assets/qrcode.js"></script><script>(function(){var el=document.querySelector(".qrc");if(!el||typeof qrcode!=="function")return;var q=qrcode(0,"M");q.addData(el.getAttribute("data-url"));q.make();el.outerHTML=q.createSvgTag({cellSize:3,margin:0,scalable:true});})();</script></body></html>';

function catalog_css()
{
    return <<<'CSS'
.cnote{margin:0 0 14px;padding:10px 12px;border:1px dashed var(--gold2);font-size:13px;color:var(--soft)}
.cg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:6px 0 22px}
.ci{border:1px solid var(--line);display:flex;flex-direction:column;break-inside:avoid;page-break-inside:avoid;background:var(--paper)}
.ci img,.ci .ph{display:block;width:100%;aspect-ratio:1/1;object-fit:contain;background:var(--zebra)}
.cb{padding:10px 12px 12px;display:flex;flex-direction:column;gap:3px}
.cb .pn{font:500 15px/1.2 'Cormorant Garamond',Georgia,serif;letter-spacing:.06em;text-transform:uppercase}
.cb .pf{font-size:11.5px;color:var(--muted)}
.cb .sz{font-size:12.5px;color:var(--soft)}
.cb .pr{font-weight:600;font-size:15px;margin-top:4px}.cb .pr s{color:var(--muted);font-weight:400;font-size:12px}
.cb .yp{align-self:flex-start;margin-top:4px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;border:1px solid var(--gold2);color:var(--gold);padding:2px 8px;border-radius:999px}
@media (max-width:640px){.cg{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cb{padding:8px 9px 10px}.cb .pn{font-size:13.5px}}
@media print{
  .cg{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
  .ci{border-color:#999!important}
  .ci img{filter:grayscale(1);background:none!important;max-height:34mm}
  .ci .ph{display:none}
  .cnote{border-color:#0b0b0b!important}
}
CSS;
}
