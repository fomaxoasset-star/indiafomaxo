<?php
// Customer quotation, in the same design as the receipt (receipt.php). Opened from the WhatsApp link
// a sales executive sends, its QR code, and inside the staff app.
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/sales.php';
require __DIR__ . '/lib/schema.php';
require __DIR__ . '/lib/field.php';
require __DIR__ . '/lib/receiptview.php';

header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');

$token = $_GET['t'] ?? '';
$quote = null;
if (preg_match('/^[0-9a-f]{32}$/', $token) && cfg() !== false) {
    try {
        migrate();
        $r = q1('SELECT qt.*, u.name AS exec_name, m.name AS made_by, s.receipt_no, st.name AS store_name, st.address AS store_address, st.phone AS store_phone
                 FROM quotes qt LEFT JOIN users u ON u.id = qt.exec_id LEFT JOIN users m ON m.id = qt.user_id LEFT JOIN sales s ON s.id = qt.sale_id
                 LEFT JOIN stores st ON st.id = qt.store_id WHERE qt.token = ?', [$token]);
        if ($r) {
            $quote = quote_out($r) + ['made_by' => (string) $r['made_by'], 'store_name' => (string) ($r['store_name'] ?? ''),
                'store_address' => (string) ($r['store_address'] ?? ''), 'store_phone' => (string) ($r['store_phone'] ?? '')];
        }
    } catch (Throwable $e) {
        $quote = null;
    }
}

if (!$quote) {
    http_response_code(404);
    exit('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FOMAXO</title>'
        . '<body style="font:16px system-ui,sans-serif;text-align:center;padding:60px 20px">This quotation link is not valid. Please ask FOMAXO for a new one.</body>');
}

$theme = in_array($_GET['theme'] ?? '', ['light', 'dark'], true) ? $_GET['theme'] : '';
echo quote_page($quote, $theme, !empty($_GET['embed']));
